"""
Smart Matching Engine — Connects demand signals to store inventory.
Uses TF-IDF cosine similarity (lightweight alternative to GNN) to match
customer demand requests with existing store products.

Provides:
  - match_demand_to_products(): Find best product matches for a demand request
  - score_stores_for_demand(): Rank stores that can fulfill a demand
  - bulk_match(): Match multiple demand signals to inventory in batch
"""

import os
import pickle
import numpy as np
from datetime import datetime
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)


class SmartMatcher:
    def __init__(self):
        self.vectorizer = TfidfVectorizer(
            max_features=5000,
            stop_words="english",
            ngram_range=(1, 2),
        )
        self.product_matrix = None
        self.product_ids = []
        self.product_meta = {}  # id -> {name, category, store, price, city}
        self.is_trained = False

    def train(self, db):
        """Build TF-IDF matrix from store product catalog."""
        try:
            products = list(
                db["groceries"].find(
                    {"isAvailable": {"$ne": False}},
                    {
                        "name": 1,
                        "category": 1,
                        "description": 1,
                        "tags": 1,
                        "price": 1,
                        "store": 1,
                        "storeCity": 1,
                        "brand": 1,
                    },
                ).limit(10000)
            )

            if len(products) < 5:
                print("[SmartMatcher] Not enough products for matching")
                self.is_trained = False
                return

            self.product_ids = []
            texts = []
            self.product_meta = {}

            for prod in products:
                pid = str(prod["_id"])
                self.product_ids.append(pid)

                # Build rich text for TF-IDF
                name = prod.get("name", "")
                category = prod.get("category", "")
                description = prod.get("description", "")
                tags = " ".join(prod.get("tags", []))
                brand = prod.get("brand", "")
                text = f"{name} {category} {description} {tags} {brand}".strip()
                texts.append(text)

                self.product_meta[pid] = {
                    "name": name,
                    "category": category,
                    "price": prod.get("price", 0),
                    "store": str(prod.get("store", "")),
                    "city": prod.get("storeCity", ""),
                }

            self.product_matrix = self.vectorizer.fit_transform(texts)
            self.is_trained = True
            print(f"[SmartMatcher] Trained on {len(self.product_ids)} products")

        except Exception as e:
            print(f"[SmartMatcher] Training error: {e}")
            self.is_trained = False

    def match_demand_to_products(
        self,
        demand_text: str,
        category: str = "",
        city: str = "",
        top_n: int = 10,
    ) -> list[dict]:
        """
        Find the top-N products matching a demand request text.
        Optionally filters by category and city.
        """
        if not self.is_trained or self.product_matrix is None:
            return []

        # Build query text
        query = f"{demand_text} {category}".strip()
        query_vec = self.vectorizer.transform([query])
        scores = cosine_similarity(query_vec, self.product_matrix).flatten()

        # Get top indices
        top_indices = np.argsort(scores)[::-1]

        results = []
        for idx in top_indices:
            if len(results) >= top_n:
                break

            pid = self.product_ids[idx]
            meta = self.product_meta.get(pid, {})
            score = float(scores[idx])

            if score < 0.05:
                continue  # Too low similarity

            # Apply optional filters
            if city and meta.get("city", "").lower() != city.lower():
                continue
            if category and meta.get("category", "").lower() != category.lower():
                continue

            results.append({
                "product_id": pid,
                "product_name": meta.get("name", ""),
                "category": meta.get("category", ""),
                "price": meta.get("price", 0),
                "store_id": meta.get("store", ""),
                "city": meta.get("city", ""),
                "match_score": round(score, 4),
            })

        return results

    def score_stores_for_demand(
        self,
        demand_text: str,
        category: str = "",
        city: str = "",
        top_n: int = 5,
    ) -> list[dict]:
        """
        Rank stores by how well their inventory matches a demand signal.
        Aggregates per-product match scores by store.
        """
        matches = self.match_demand_to_products(
            demand_text, category, city, top_n=50
        )

        store_scores: dict[str, dict] = {}
        for match in matches:
            sid = match["store_id"]
            if sid not in store_scores:
                store_scores[sid] = {
                    "store_id": sid,
                    "city": match["city"],
                    "total_score": 0.0,
                    "matching_products": 0,
                    "top_product": match["product_name"],
                    "best_price": match["price"],
                }
            store_scores[sid]["total_score"] += match["match_score"]
            store_scores[sid]["matching_products"] += 1

        ranked = sorted(
            store_scores.values(),
            key=lambda x: x["total_score"],
            reverse=True,
        )

        for i, store in enumerate(ranked):
            store["rank"] = i + 1
            store["total_score"] = round(store["total_score"], 4)

        return ranked[:top_n]

    def bulk_match(self, db, limit: int = 20) -> list[dict]:
        """
        Match top unresolved demand requests to existing inventory.
        Returns demand→product matches for the StockThisWidget.
        """
        try:
            demands = list(
                db["demandrequests"].find(
                    {"status": {"$nin": ["fulfilled", "rejected"]}},
                ).sort("upvoteCount", -1).limit(limit)
            )

            results = []
            for demand in demands:
                text = demand.get("productName", "")
                category = demand.get("category", "")
                city = demand.get("city", "")

                matches = self.match_demand_to_products(
                    text, category, city, top_n=3
                )

                results.append({
                    "demand_id": str(demand["_id"]),
                    "demand_product": text,
                    "demand_category": category,
                    "demand_city": city,
                    "upvotes": demand.get("upvoteCount", 0),
                    "matches": matches,
                    "has_match": len(matches) > 0,
                    "best_match_score": matches[0]["match_score"] if matches else 0,
                })

            return results

        except Exception as e:
            print(f"[SmartMatcher] Bulk match error: {e}")
            return []

    def save(self):
        if self.is_trained:
            path = os.path.join(MODEL_DIR, "smart_matcher.pkl")
            with open(path, "wb") as f:
                pickle.dump({
                    "vectorizer": self.vectorizer,
                    "product_matrix": self.product_matrix,
                    "product_ids": self.product_ids,
                    "product_meta": self.product_meta,
                    "is_trained": True,
                }, f)

    def load(self):
        path = os.path.join(MODEL_DIR, "smart_matcher.pkl")
        if os.path.exists(path):
            with open(path, "rb") as f:
                data = pickle.load(f)
                self.vectorizer = data["vectorizer"]
                self.product_matrix = data["product_matrix"]
                self.product_ids = data["product_ids"]
                self.product_meta = data["product_meta"]
                self.is_trained = data.get("is_trained", True)
            print(f"[SmartMatcher] Loaded matcher with {len(self.product_ids)} products")
