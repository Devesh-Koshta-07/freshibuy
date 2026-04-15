"""
Collaborative Filtering Model
Uses sklearn NMF (Non-negative Matrix Factorization) on user-item interaction matrix.
"""

import numpy as np
import scipy.sparse as sp
from sklearn.decomposition import NMF
import pickle
import os
from datetime import datetime

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)


class CollaborativeFilter:
    def __init__(self):
        self.model: NMF | None = None
        self.user_factors = None  # W matrix (users × latent)
        self.item_factors = None  # H matrix (latent × items)
        self.user_map: dict[str, int] = {}  # user_id -> matrix index
        self.item_map: dict[str, int] = {}  # product_id -> matrix index
        self.reverse_item_map: dict[int, str] = {}
        self.reverse_user_map: dict[int, str] = {}
        self.product_names: dict[str, str] = {}
        self.interaction_matrix = None
        self.is_trained = False

    def _build_interaction_matrix(self, db) -> sp.csr_matrix | None:
        """Build a sparse user-item interaction matrix from orders & events."""
        # Get purchase data
        orders = list(
            db["orders"].find(
                {"status": {"$ne": "cancelled"}},
                {"user": 1, "items": 1},
            )
        )

        # Get click/view events for implicit signals
        events = list(
            db["userevents"].find(
                {"eventType": {"$in": ["click", "view", "add_to_cart"]}},
                {"userId": 1, "productId": 1, "eventType": 1},
            )
        )

        # Collect all user-item interactions with weights
        interactions: dict[tuple[str, str], float] = {}

        # Purchases are strongest signals (weight = 5)
        for order in orders:
            uid = str(order["user"])
            for item in order.get("items", []):
                pid = str(item.get("grocery", ""))
                pname = item.get("name", "")
                if pid and uid:
                    key = (uid, pid)
                    interactions[key] = interactions.get(key, 0) + 5
                    self.product_names[pid] = pname

        # Event weights: add_to_cart=3, click=2, view=1
        event_weights = {"add_to_cart": 3, "click": 2, "view": 1}
        for event in events:
            uid = str(event.get("userId", ""))
            pid = str(event.get("productId", ""))
            etype = event.get("eventType", "view")
            if pid and uid:
                key = (uid, pid)
                interactions[key] = interactions.get(key, 0) + event_weights.get(etype, 1)

        if not interactions:
            return None

        # Build maps
        users = sorted(set(k[0] for k in interactions))
        items = sorted(set(k[1] for k in interactions))

        self.user_map = {uid: i for i, uid in enumerate(users)}
        self.item_map = {pid: i for i, pid in enumerate(items)}
        self.reverse_item_map = {i: pid for pid, i in self.item_map.items()}
        self.reverse_user_map = {i: uid for uid, i in self.user_map.items()}

        # Build sparse matrix
        rows, cols, data = [], [], []
        for (uid, pid), weight in interactions.items():
            rows.append(self.user_map[uid])
            cols.append(self.item_map[pid])
            data.append(float(weight))

        matrix = sp.csr_matrix(
            (data, (rows, cols)),
            shape=(len(users), len(items)),
        )

        return matrix

    def train(self, db):
        """Train NMF collaborative filtering model."""
        try:
            matrix = self._build_interaction_matrix(db)
            if matrix is None or matrix.nnz < 5:
                print("[CollabFilter] Not enough interactions for training")
                self.is_trained = False
                return

            self.interaction_matrix = matrix

            n_components = min(64, matrix.shape[0] - 1, matrix.shape[1] - 1)
            n_components = max(n_components, 2)

            self.model = NMF(
                n_components=n_components,
                init="nndsvda",
                max_iter=200,
                random_state=42,
            )
            self.user_factors = self.model.fit_transform(matrix)
            self.item_factors = self.model.components_  # shape: (n_components, n_items)
            self.is_trained = True

            print(
                f"[CollabFilter] Trained: {matrix.shape[0]} users × {matrix.shape[1]} items, {matrix.nnz} interactions"
            )

        except Exception as e:
            print(f"[CollabFilter] Training error: {e}")
            self.is_trained = False

    def recommend(self, user_id: str, n: int = 50) -> list[dict]:
        """Get top N recommendations for a user."""
        if not self.is_trained or self.user_factors is None or self.item_factors is None:
            return []

        if user_id not in self.user_map:
            return []  # New user — no collaborative data yet

        user_idx = self.user_map[user_id]

        try:
            # Predicted scores = user_factors[user] dot item_factors
            scores = self.user_factors[user_idx] @ self.item_factors

            # Zero out already-interacted items
            if self.interaction_matrix is not None:
                interacted = self.interaction_matrix[user_idx].toarray().flatten()
                scores[interacted > 0] = -1

            # Get top N
            top_indices = np.argsort(scores)[::-1][:n]

            results = []
            for item_idx in top_indices:
                if scores[item_idx] <= 0:
                    continue
                pid = self.reverse_item_map.get(int(item_idx), "")
                if pid:
                    results.append(
                        {
                            "product_id": pid,
                            "product_name": self.product_names.get(pid, ""),
                            "score": round(float(scores[item_idx]), 4),
                            "source": "collaborative_filtering",
                        }
                    )

            return results
        except Exception as e:
            print(f"[CollabFilter] Recommendation error: {e}")
            return []

    def similar_items(self, product_id: str, n: int = 10) -> list[dict]:
        """Find similar items based on collaborative patterns."""
        if not self.is_trained or self.item_factors is None:
            return []

        if product_id not in self.item_map:
            return []

        item_idx = self.item_map[product_id]

        try:
            # Cosine similarity in latent space
            item_vec = self.item_factors[:, item_idx]
            # Compute similarity with all items
            norms = np.linalg.norm(self.item_factors, axis=0)
            norms[norms == 0] = 1  # avoid division by zero
            similarities = (self.item_factors.T @ item_vec) / (norms * np.linalg.norm(item_vec) + 1e-10)

            top_indices = np.argsort(similarities)[::-1][1:n + 1]

            results = []
            for iid in top_indices:
                pid = self.reverse_item_map.get(int(iid), "")
                if pid and pid != product_id:
                    results.append(
                        {
                            "product_id": pid,
                            "product_name": self.product_names.get(pid, ""),
                            "score": round(float(similarities[iid]), 4),
                        }
                    )

            return results[:n]
        except Exception:
            return []

    def save(self):
        if self.is_trained:
            path = os.path.join(MODEL_DIR, "collab_filter.pkl")
            with open(path, "wb") as f:
                pickle.dump(
                    {
                        "model": self.model,
                        "user_factors": self.user_factors,
                        "item_factors": self.item_factors,
                        "user_map": self.user_map,
                        "item_map": self.item_map,
                        "reverse_item_map": self.reverse_item_map,
                        "reverse_user_map": self.reverse_user_map,
                        "product_names": self.product_names,
                        "interaction_matrix": self.interaction_matrix,
                        "is_trained": True,
                    },
                    f,
                )

    def load(self):
        path = os.path.join(MODEL_DIR, "collab_filter.pkl")
        if os.path.exists(path):
            with open(path, "rb") as f:
                data = pickle.load(f)
                self.model = data.get("model")
                self.user_factors = data.get("user_factors")
                self.item_factors = data.get("item_factors")
                self.user_map = data.get("user_map", {})
                self.item_map = data.get("item_map", {})
                self.reverse_item_map = data.get("reverse_item_map", {})
                self.reverse_user_map = data.get("reverse_user_map", {})
                self.product_names = data.get("product_names", {})
                self.interaction_matrix = data.get("interaction_matrix")
                self.is_trained = data.get("is_trained", False)
            print(f"[CollabFilter] Loaded model from disk")
