"""
Sequence Model (LSTM) for Next-Basket Prediction
Predicts what products a user will buy next based on their order sequence.
"""

import numpy as np
import pickle
import os
from datetime import datetime
from collections import Counter

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)


class SequencePredictor:
    """
    Lightweight sequence-based predictor using product co-occurrence patterns.
    Uses Markov chain approach: P(next_item | last_basket_items).
    A full PyTorch LSTM can be swapped in when data volume justifies it.
    """

    def __init__(self):
        self.transition_matrix: dict[str, Counter] = {}  # product -> next products
        self.co_occurrence_matrix: dict[str, Counter] = {}  # product -> items in same basket
        self.product_names: dict[str, str] = {}
        self.user_sequences: dict[str, list[list[str]]] = {}  # user -> list of baskets
        self.is_trained = False

    def train(self, db):
        """Train sequence model from user order histories."""
        try:
            orders = list(
                db["orders"]
                .find(
                    {"status": {"$ne": "cancelled"}},
                    {"user": 1, "items": 1, "createdAt": 1},
                )
                .sort("createdAt", 1)
            )

            if not orders:
                print("[SequenceModel] No orders found")
                self.is_trained = False
                return

            # Build user order sequences
            self.user_sequences = {}
            for order in orders:
                uid = str(order["user"])
                basket = []
                for item in order.get("items", []):
                    pid = str(item.get("grocery", ""))
                    name = item.get("name", "")
                    if pid:
                        basket.append(pid)
                        self.product_names[pid] = name

                if basket:
                    if uid not in self.user_sequences:
                        self.user_sequences[uid] = []
                    self.user_sequences[uid].append(basket)

            # Build transition matrix: for each product in basket N,
            # what products appear in basket N+1?
            self.transition_matrix = {}
            for uid, sequences in self.user_sequences.items():
                for i in range(len(sequences) - 1):
                    current_basket = sequences[i]
                    next_basket = sequences[i + 1]
                    for current_item in current_basket:
                        # Transition matrix (Next basket)
                        if current_item not in self.transition_matrix:
                            self.transition_matrix[current_item] = Counter()
                        for next_item in next_basket:
                            self.transition_matrix[current_item][next_item] += 1
                        
                        # Co-occurrence matrix (Same basket)
                        if current_item not in self.co_occurrence_matrix:
                            self.co_occurrence_matrix[current_item] = Counter()
                        for other_item in current_basket:
                            if current_item != other_item:
                                self.co_occurrence_matrix[current_item][other_item] += 1

            self.is_trained = True
            print(
                f"[SequenceModel] Trained on {len(self.user_sequences)} users, "
                f"{len(self.transition_matrix)} product transitions"
            )

        except Exception as e:
            print(f"[SequenceModel] Training error: {e}")
            self.is_trained = False

    def predict_next_basket(self, user_id: str, n: int = 50) -> list[dict]:
        """Predict next basket for a user based on their last basket."""
        if not self.is_trained:
            return []

        if user_id not in self.user_sequences or not self.user_sequences[user_id]:
            return []

        last_basket = self.user_sequences[user_id][-1]

        # Aggregate transition scores for all items in the last basket
        scores: Counter = Counter()
        for item in last_basket:
            if item in self.transition_matrix:
                for next_item, count in self.transition_matrix[item].items():
                    if next_item not in last_basket:  # Don't re-recommend what they just bought... unless it's a regular item
                        scores[next_item] += count

        # Also add replenishment items (items that appear frequently in user's history)
        all_items: Counter = Counter()
        for basket in self.user_sequences[user_id]:
            for item in basket:
                all_items[item] += 1

        # Boost items bought frequently (likely staples)
        for item, freq in all_items.items():
            if freq >= 3:  # Bought 3+ times = likely a staple
                scores[item] += freq * 2

        top_items = scores.most_common(n)

        results = []
        for pid, score in top_items:
            results.append(
                {
                    "product_id": pid,
                    "product_name": self.product_names.get(pid, ""),
                    "score": float(score),
                    "source": "sequence_model",
                }
            )

        return results

    def get_frequently_bought_together(self, product_id: str, n: int = 10) -> list[dict]:
        """Get products frequently bought in the same basket as the given product."""
        if not self.is_trained or product_id not in self.co_occurrence_matrix:
            return []

        top_items = self.co_occurrence_matrix[product_id].most_common(n)
        
        results = []
        for pid, count in top_items:
            results.append({
                "product_id": pid,
                "product_name": self.product_names.get(pid, ""),
                "score": float(count),
                "source": "fbt_model"
            })
        return results

    def predict_next_order_date(self, user_id: str) -> dict:
        """Predict when a user will place their next order."""
        if user_id not in self.user_sequences:
            return {"predicted_date": None, "confidence": "none"}

        # We need actual timestamps — get them from DB separately
        # For now return based on sequence count
        num_orders = len(self.user_sequences[user_id])
        if num_orders < 2:
            return {"predicted_date": None, "confidence": "low", "reason": "Not enough order history"}

        return {"predicted_date": None, "confidence": "medium", "num_orders": num_orders}

    def get_replenishment_items(self, user_id: str) -> list[dict]:
        """Get items the user regularly buys and might need again."""
        if user_id not in self.user_sequences:
            return []

        all_items: Counter = Counter()
        for basket in self.user_sequences[user_id]:
            for item in basket:
                all_items[item] += 1

        total_baskets = len(self.user_sequences[user_id])

        results = []
        for pid, count in all_items.most_common(20):
            frequency = count / total_baskets
            if frequency >= 0.3:  # Bought in 30%+ of orders
                results.append(
                    {
                        "product_id": pid,
                        "product_name": self.product_names.get(pid, ""),
                        "purchase_frequency": round(frequency * 100, 1),
                        "times_bought": count,
                    }
                )

        return results

    def save(self):
        if self.is_trained:
            path = os.path.join(MODEL_DIR, "sequence_model.pkl")
            with open(path, "wb") as f:
                pickle.dump(
                    {
                        "transition_matrix": self.transition_matrix,
                        "co_occurrence_matrix": self.co_occurrence_matrix,
                        "product_names": self.product_names,
                        "user_sequences": self.user_sequences,
                        "is_trained": True,
                    },
                    f,
                )

    def load(self):
        path = os.path.join(MODEL_DIR, "sequence_model.pkl")
        if os.path.exists(path):
            with open(path, "rb") as f:
                data = pickle.load(f)
                self.transition_matrix = data.get("transition_matrix", {})
                self.co_occurrence_matrix = data.get("co_occurrence_matrix", {})
                self.product_names = data.get("product_names", {})
                self.user_sequences = data.get("user_sequences", {})
                self.is_trained = data.get("is_trained", False)
            print(f"[SequenceModel] Loaded model from disk")
