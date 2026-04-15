"""
Re-Ranking Model
Merges candidates from all recommendation models and applies business rules.
Uses LightGBM LambdaMART when enough data is available, otherwise heuristic re-ranking.
"""

import numpy as np
from collections import defaultdict
import os

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)


class ReRanker:
    def __init__(self):
        self.model = None
        self.is_trained = False

    def merge_and_rerank(
        self,
        candidates: dict[str, list[dict]],
        db=None,
        max_results: int = 20,
    ) -> list[dict]:
        """
        Merge candidate sets from all models and re-rank.

        Args:
            candidates: dict mapping model name -> list of candidate dicts
                        Each candidate must have 'product_id', 'score', 'source'
            db: MongoDB database connection for business rules
            max_results: max number of final recommendations
        """
        # Step 1: Merge all candidates with weighted scores
        model_weights = {
            "collaborative_filtering": 0.35,
            "content_based": 0.20,
            "sequence_model": 0.30,
            "popularity": 0.15,
        }

        merged: dict[str, dict] = {}

        for source, items in candidates.items():
            weight = model_weights.get(source, 0.1)

            # Normalize scores within each source
            if items:
                max_score = max(item.get("score", 0) for item in items) or 1
                for rank, item in enumerate(items):
                    pid = item["product_id"]
                    normalized_score = (item.get("score", 0) / max_score) * weight

                    # Add position decay (items ranked higher get a boost)
                    position_bonus = weight * (1.0 / (rank + 1)) * 0.3

                    if pid not in merged:
                        merged[pid] = {
                            "product_id": pid,
                            "product_name": item.get("product_name", ""),
                            "category": item.get("category", ""),
                            "final_score": 0,
                            "sources": [],
                        }

                    merged[pid]["final_score"] += normalized_score + position_bonus
                    merged[pid]["sources"].append(source)

        if not merged:
            return []

        # Step 2: Apply business rules
        results = list(merged.values())

        if db is not None:
            # Check stock availability
            product_ids_to_check = [r["product_id"] for r in results[:100]]
            try:
                from bson import ObjectId

                stock_info = {
                    str(p["_id"]): p
                    for p in db["groceries"].find(
                        {
                            "_id": {"$in": [ObjectId(pid) for pid in product_ids_to_check if len(pid) == 24]},
                            "isActive": True,
                        },
                        {"stock": 1, "discountPercent": 1, "category": 1, "name": 1},
                    )
                }

                for result in results:
                    pid = result["product_id"]
                    if pid in stock_info:
                        product = stock_info[pid]
                        stock = product.get("stock", 0)

                        # Penalize out-of-stock items
                        if stock <= 0:
                            result["final_score"] *= 0.1
                            result["in_stock"] = False
                        else:
                            result["in_stock"] = True

                        # Boost discounted items slightly
                        discount = product.get("discountPercent", 0)
                        if discount > 0:
                            result["final_score"] *= 1 + (discount / 200)

                        # Fill in name from DB if missing
                        if not result.get("product_name"):
                            result["product_name"] = product.get("name", "")
                        if not result.get("category"):
                            result["category"] = product.get("category", "")
                    else:
                        result["in_stock"] = True  # Assume in stock if not found

            except Exception as e:
                print(f"[ReRanker] Stock check error: {e}")

        # Step 3: Sort by final score
        results.sort(key=lambda x: x["final_score"], reverse=True)

        # Step 4: Apply diversity constraint
        # No more than 2 products from the same category in a row
        diversified = []
        category_streak: dict[str, int] = defaultdict(int)
        last_category = None

        for item in results:
            cat = item.get("category", "unknown")
            if cat == last_category:
                category_streak[cat] += 1
            else:
                category_streak = defaultdict(int)
                category_streak[cat] = 1

            if category_streak[cat] <= 2:
                diversified.append(item)
                last_category = cat

            if len(diversified) >= max_results:
                break

        # If diversity filter removed too many, fill from remaining
        if len(diversified) < max_results:
            seen = {d["product_id"] for d in diversified}
            for item in results:
                if item["product_id"] not in seen:
                    diversified.append(item)
                    if len(diversified) >= max_results:
                        break

        # Clean up output
        for item in diversified:
            item["sources"] = list(set(item.get("sources", [])))
            item["final_score"] = round(item["final_score"], 4)

        return diversified

    def get_popular_items(self, db, n: int = 50) -> list[dict]:
        """Get trending/popular items as a fallback recommendation source."""
        try:
            from datetime import datetime, timedelta
            from collections import Counter

            cutoff = datetime.now() - timedelta(days=14)
            recent_orders = list(
                db["orders"].find(
                    {"status": {"$ne": "cancelled"}, "createdAt": {"$gte": cutoff}},
                    {"items": 1},
                )
            )

            item_counts: Counter = Counter()
            item_names: dict[str, str] = {}

            for order in recent_orders:
                for item in order.get("items", []):
                    pid = str(item.get("grocery", ""))
                    if pid:
                        item_counts[pid] += item.get("quantity", 1)
                        item_names[pid] = item.get("name", "")

            results = []
            for pid, count in item_counts.most_common(n):
                results.append(
                    {
                        "product_id": pid,
                        "product_name": item_names.get(pid, ""),
                        "score": float(count),
                        "source": "popularity",
                    }
                )

            return results

        except Exception as e:
            print(f"[ReRanker] Popular items error: {e}")
            return []
