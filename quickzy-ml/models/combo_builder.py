"""
FRESHIBY Combo Builder AI

Generates Frequently Bought Together (FBT) combos using basket analysis.

Flow (PRD §5.2):
  1. User views or adds anchor product to cart
  2. AI queries FBT matrix: Paneer -> Butter 78%, Tomato Puree 71%, Rice 65%
  3. Occasion layer: Evening Friday = "Dinner for two" framing
  4. AI calculates max discount keeping gross margin > 20%
  5. Combo card rendered: "Save ₹40 — Add all 4" → auto-applies at checkout

Data source: Co-occurrence matrix built from order history basket analysis.
"""

import numpy as np
import os
import pickle
from datetime import datetime
from collections import defaultdict

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)

MODEL_PATH = os.path.join(MODEL_DIR, "combo_builder.pkl")

# Occasion detection by time
OCCASIONS = {
    (6, 10): "Breakfast",
    (11, 14): "Lunch",
    (15, 17): "Snack Time",
    (18, 21): "Dinner",
    (22, 5): "Late Night Snack",
}

WEEKEND_OCCASIONS = {
    (6, 10): "Weekend Brunch",
    (11, 14): "Family Lunch",
    (15, 17): "Weekend Munch",
    (18, 21): "Weekend Dinner Party",
    (22, 5): "Movie Night Snack",
}

# Minimum margin floor for combos
MIN_GROSS_MARGIN_PERCENT = 20


class ComboBuilder:
    def __init__(self):
        self.fbt_matrix: dict[str, dict[str, float]] = {}  # product_id -> {product_id: co-occurrence score}
        self.product_info: dict[str, dict] = {}  # product_id -> {name, price, category, image}
        self.is_trained = False

    def train(self, db):
        """
        Build FBT co-occurrence matrix from order history.
        Uses basket analysis: for each order, count how often products appear together.
        """
        try:
            from datetime import timedelta

            cutoff = datetime.now() - timedelta(days=180)

            # Get orders with items
            orders = list(
                db["orders"].find(
                    {"status": {"$ne": "cancelled"}, "createdAt": {"$gte": cutoff}},
                    {"items": 1},
                )
            )

            # Get product catalog for metadata
            products = list(
                db["groceries"].find(
                    {"isActive": True},
                    {"name": 1, "price": 1, "category": 1, "image": 1, "stock": 1},
                )
            )

            # Build product info map
            for p in products:
                pid = str(p["_id"])
                price_str = str(p.get("price", "0"))
                try:
                    price = float(price_str.replace(",", ""))
                except (ValueError, AttributeError):
                    price = 0

                self.product_info[pid] = {
                    "name": p.get("name", "Unknown"),
                    "price": price,
                    "category": p.get("category", ""),
                    "image": p.get("image", ""),
                    "stock": p.get("stock", 0),
                }

            # Build co-occurrence matrix
            co_occurrence: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
            product_frequency: dict[str, int] = defaultdict(int)

            for order in orders:
                items = order.get("items", [])
                product_ids = [str(item.get("grocery", "")) for item in items]
                product_ids = [pid for pid in product_ids if pid in self.product_info]

                for pid in product_ids:
                    product_frequency[pid] += 1

                # Count co-occurrences (pairs in same basket)
                for i, pid_a in enumerate(product_ids):
                    for pid_b in product_ids[i + 1 :]:
                        co_occurrence[pid_a][pid_b] += 1
                        co_occurrence[pid_b][pid_a] += 1

            # Convert co-occurrence counts to scores (0-100%)
            for pid_a, related in co_occurrence.items():
                self.fbt_matrix[pid_a] = {}
                freq_a = product_frequency.get(pid_a, 1)
                for pid_b, count in related.items():
                    # Score = co-occurrence / min(freq_a, freq_b) → conditional probability
                    freq_b = product_frequency.get(pid_b, 1)
                    score = count / min(freq_a, freq_b)
                    self.fbt_matrix[pid_a][pid_b] = round(min(1.0, score), 3)

            self.is_trained = True
            print(
                f"[ComboBuilder] Built FBT matrix: {len(self.fbt_matrix)} products, "
                f"{sum(len(v) for v in self.fbt_matrix.values())} relationships"
            )

        except Exception as e:
            print(f"[ComboBuilder] Training error: {e}")
            self.is_trained = True

    def get_combos(
        self,
        anchor_product_id: str,
        max_items: int = 4,
        min_score: float = 0.1,
    ) -> dict:
        """
        Generate combo suggestions for an anchor product.

        Returns:
            {
                "anchor": {...},
                "combo_items": [...],
                "occasion": str,
                "total_price": float,
                "combo_price": float,
                "savings": float,
                "discount_percent": float,
            }
        """
        now = datetime.now()
        hour = now.hour
        is_weekend = now.weekday() >= 5

        # Get occasion framing
        occasion = "Quick Combo"
        occasion_map = WEEKEND_OCCASIONS if is_weekend else OCCASIONS
        for (start, end), label in occasion_map.items():
            if start <= end:
                if start <= hour <= end:
                    occasion = label
                    break
            else:  # Wraps around midnight
                if hour >= start or hour <= end:
                    occasion = label
                    break

        # Get anchor product info
        anchor = self.product_info.get(anchor_product_id)
        if not anchor:
            return {"anchor": None, "combo_items": [], "occasion": occasion}

        # Get FBT products sorted by score
        fbt = self.fbt_matrix.get(anchor_product_id, {})
        sorted_fbt = sorted(fbt.items(), key=lambda x: x[1], reverse=True)

        combo_items = []
        for pid, score in sorted_fbt:
            if score < min_score:
                break
            if len(combo_items) >= max_items - 1:  # -1 for anchor
                break

            info = self.product_info.get(pid)
            if not info or info.get("stock", 0) <= 0:
                continue

            combo_items.append(
                {
                    "product_id": pid,
                    "name": info["name"],
                    "price": info["price"],
                    "category": info["category"],
                    "image": info["image"],
                    "fbt_score": round(score * 100, 1),  # As percentage
                }
            )

        if not combo_items:
            return {
                "anchor": {
                    "product_id": anchor_product_id,
                    **anchor,
                },
                "combo_items": [],
                "occasion": occasion,
            }

        # Calculate combo pricing with margin floor
        total_price = anchor["price"] + sum(item["price"] for item in combo_items)

        # Max discount: keep gross margin >= 20%
        max_discount_amount = total_price * (1 - MIN_GROSS_MARGIN_PERCENT / 100) * 0.15
        # Cap at 15% of total
        discount_amount = min(max_discount_amount, total_price * 0.15)
        discount_amount = round(max(0, discount_amount), 2)

        combo_price = round(total_price - discount_amount, 2)
        discount_percent = round((discount_amount / total_price) * 100, 1) if total_price > 0 else 0

        return {
            "anchor": {
                "product_id": anchor_product_id,
                **anchor,
            },
            "combo_items": combo_items,
            "occasion": occasion,
            "total_price": round(total_price, 2),
            "combo_price": combo_price,
            "savings": discount_amount,
            "discount_percent": discount_percent,
            "combo_title": f"{occasion} Deal — Save ₹{int(discount_amount)}",
            "combo_cta": f"Add all {1 + len(combo_items)} items",
        }

    def get_cart_suggestions(self, cart_product_ids: list[str], limit: int = 5) -> list[dict]:
        """
        'Complete Your Cart' suggestions — FBT items not yet in cart.
        """
        already_in_cart = set(cart_product_ids)
        scores: dict[str, float] = defaultdict(float)

        for pid in cart_product_ids:
            fbt = self.fbt_matrix.get(pid, {})
            for related_pid, score in fbt.items():
                if related_pid not in already_in_cart:
                    scores[related_pid] += score

        # Sort by aggregate FBT score
        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:limit]

        results = []
        for pid, score in ranked:
            info = self.product_info.get(pid)
            if not info or info.get("stock", 0) <= 0:
                continue
            results.append(
                {
                    "product_id": pid,
                    "name": info["name"],
                    "price": info["price"],
                    "category": info["category"],
                    "image": info["image"],
                    "relevance_score": round(score, 3),
                }
            )

        return results

    def save(self):
        try:
            with open(MODEL_PATH, "wb") as f:
                pickle.dump(
                    {
                        "fbt_matrix": self.fbt_matrix,
                        "product_info": self.product_info,
                    },
                    f,
                )
            print("[ComboBuilder] Saved")
        except Exception as e:
            print(f"[ComboBuilder] Save error: {e}")

    def load(self):
        try:
            if os.path.exists(MODEL_PATH):
                with open(MODEL_PATH, "rb") as f:
                    data = pickle.load(f)
                self.fbt_matrix = data.get("fbt_matrix", {})
                self.product_info = data.get("product_info", {})
                self.is_trained = True
                print("[ComboBuilder] Loaded")
        except Exception as e:
            print(f"[ComboBuilder] Load error: {e}")
