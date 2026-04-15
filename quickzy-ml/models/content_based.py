"""
Content-Based Filtering Model
TF-IDF + cosine similarity on product attributes for item-to-item recommendations.
"""

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import pickle
import os

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)


class ContentBasedFilter:
    def __init__(self):
        self.vectorizer = TfidfVectorizer(
            max_features=5000,
            stop_words="english",
            ngram_range=(1, 2),
        )
        self.tfidf_matrix = None
        self.product_ids: list[str] = []
        self.product_info: dict[str, dict] = {}
        self.is_trained = False

    def train(self, db):
        """Build TF-IDF vectors from product catalog attributes."""
        try:
            products = list(
                db["groceries"].find(
                    {"isActive": True},
                    {"name": 1, "category": 1, "price": 1, "unit": 1},
                )
            )

            if not products or len(products) < 3:
                print("[ContentBased] Not enough products for training")
                self.is_trained = False
                return

            self.product_ids = []
            documents = []

            for product in products:
                pid = str(product["_id"])
                name = product.get("name", "")
                category = product.get("category", "")
                unit = product.get("unit", "")

                # Build text representation
                doc = f"{name} {category} {unit} {category}"
                documents.append(doc)
                self.product_ids.append(pid)
                self.product_info[pid] = {
                    "name": name,
                    "category": category,
                    "price": product.get("price", "0"),
                }

            self.tfidf_matrix = self.vectorizer.fit_transform(documents)
            self.is_trained = True

            print(f"[ContentBased] Trained on {len(products)} products")

        except Exception as e:
            print(f"[ContentBased] Training error: {e}")
            self.is_trained = False

    def similar_products(self, product_id: str, n: int = 20) -> list[dict]:
        """Find products similar to a given product."""
        if not self.is_trained or self.tfidf_matrix is None:
            return []

        if product_id not in self.product_ids:
            return []

        idx = self.product_ids.index(product_id)
        product_vector = self.tfidf_matrix[idx]

        similarities = cosine_similarity(product_vector, self.tfidf_matrix).flatten()

        # Get top N similar products (excluding self)
        similar_indices = similarities.argsort()[::-1][1 : n + 1]

        results = []
        for sim_idx in similar_indices:
            pid = self.product_ids[sim_idx]
            info = self.product_info.get(pid, {})
            results.append(
                {
                    "product_id": pid,
                    "product_name": info.get("name", ""),
                    "category": info.get("category", ""),
                    "similarity_score": round(float(similarities[sim_idx]), 4),
                    "source": "content_based",
                }
            )

        return results

    def recommend_for_user(self, db, user_id: str, n: int = 50) -> list[dict]:
        """
        Recommend products similar to what a user has bought before.
        Builds a user profile vector from their purchase history.
        Falls back to category-diverse recommendations for cold-start users.
        """
        if not self.is_trained or self.tfidf_matrix is None:
            return []

        # Get user's purchased products
        orders = list(
            db["orders"].find(
                {"user": user_id, "status": {"$ne": "cancelled"}},
                {"items.grocery": 1},
            )
        )

        purchased_pids = set()
        for order in orders:
            for item in order.get("items", []):
                pid = str(item.get("grocery", ""))
                if pid:
                    purchased_pids.add(pid)

        if not purchased_pids:
            # Cold-start: return category-diverse recommendations
            return self._cold_start_recommendations(user_id, n)

        # Build user profile as average of purchased product vectors
        purchased_indices = [
            self.product_ids.index(pid)
            for pid in purchased_pids
            if pid in self.product_ids
        ]

        if not purchased_indices:
            return self._cold_start_recommendations(user_id, n)

        user_profile = self.tfidf_matrix[purchased_indices].mean(axis=0)
        user_profile = np.asarray(user_profile)

        similarities = cosine_similarity(user_profile, self.tfidf_matrix).flatten()

        # Exclude already purchased
        for idx in purchased_indices:
            similarities[idx] = -1

        top_indices = similarities.argsort()[::-1][:n]

        results = []
        for idx in top_indices:
            if similarities[idx] <= 0:
                continue
            pid = self.product_ids[idx]
            info = self.product_info.get(pid, {})
            results.append(
                {
                    "product_id": pid,
                    "product_name": info.get("name", ""),
                    "category": info.get("category", ""),
                    "score": round(float(similarities[idx]), 4),
                    "source": "content_based",
                }
            )

        return results

    def _cold_start_recommendations(self, user_id: str, n: int = 50) -> list[dict]:
        """
        Generate diverse recommendations for new users without purchase history.
        Uses a deterministic seed based on user_id so each user gets a unique but
        consistent set of recommendations.
        """
        if not self.product_ids or not self.product_info:
            return []

        import hashlib

        # Create a user-specific seed for deterministic but unique ordering
        seed = int(hashlib.md5(user_id.encode()).hexdigest()[:8], 16)
        rng = np.random.RandomState(seed)

        # Group products by category
        categories: dict[str, list[str]] = {}
        for pid in self.product_ids:
            info = self.product_info.get(pid, {})
            cat = info.get("category", "Other")
            if cat not in categories:
                categories[cat] = []
            categories[cat].append(pid)

        # Shuffle products within each category using user-specific seed
        for cat in categories:
            rng.shuffle(categories[cat])

        # Round-robin pick from each category for diversity
        results = []
        cat_list = list(categories.keys())
        rng.shuffle(cat_list)  # Randomize category order per user
        cat_idx = 0
        cat_pointers = {cat: 0 for cat in cat_list}

        while len(results) < n and cat_pointers:
            cat = cat_list[cat_idx % len(cat_list)]
            pointer = cat_pointers.get(cat, 0)

            if pointer < len(categories.get(cat, [])):
                pid = categories[cat][pointer]
                info = self.product_info.get(pid, {})
                results.append({
                    "product_id": pid,
                    "product_name": info.get("name", ""),
                    "category": info.get("category", ""),
                    "score": round(1.0 - (len(results) * 0.01), 4),
                    "source": "content_based",
                })
                cat_pointers[cat] = pointer + 1
            else:
                # This category exhausted, remove it
                del cat_pointers[cat]
                cat_list = [c for c in cat_list if c in cat_pointers]
                if not cat_list:
                    break

            cat_idx += 1

        return results

    def save(self):
        if self.is_trained:
            path = os.path.join(MODEL_DIR, "content_based.pkl")
            with open(path, "wb") as f:
                pickle.dump(
                    {
                        "vectorizer": self.vectorizer,
                        "tfidf_matrix": self.tfidf_matrix,
                        "product_ids": self.product_ids,
                        "product_info": self.product_info,
                        "is_trained": True,
                    },
                    f,
                )

    def load(self):
        path = os.path.join(MODEL_DIR, "content_based.pkl")
        if os.path.exists(path):
            with open(path, "rb") as f:
                data = pickle.load(f)
                self.vectorizer = data.get("vectorizer", self.vectorizer)
                self.tfidf_matrix = data.get("tfidf_matrix")
                self.product_ids = data.get("product_ids", [])
                self.product_info = data.get("product_info", {})
                self.is_trained = data.get("is_trained", False)
            print(f"[ContentBased] Loaded model from disk")
