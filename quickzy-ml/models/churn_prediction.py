"""
Churn Prediction Model
Random Forest classifier to identify users likely to stop using FRESHIBY in the next 30 days.
"""

import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
import pickle
import os

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)


class ChurnPredictor:
    def __init__(self):
        self.model: RandomForestClassifier | None = None
        self.scaler = StandardScaler()
        self.is_trained = False
        self.feature_names = [
            "days_since_last_order",
            "total_orders",
            "avg_days_between_orders",
            "order_frequency_change",
            "avg_basket_size",
            "basket_size_change",
            "total_spend",
            "category_breadth",
            "cart_abandonment_rate",
            "account_age_days",
        ]

    def _compute_user_features(self, db) -> pd.DataFrame:
        """Compute churn prediction features for all users."""
        now = datetime.now()
        cutoff_90 = now - timedelta(days=90)
        cutoff_30 = now - timedelta(days=30)

        # Get all orders
        orders = list(
            db["orders"].find(
                {"status": {"$ne": "cancelled"}},
                {"user": 1, "items": 1, "totalAmount": 1, "createdAt": 1},
            )
        )

        if not orders:
            return pd.DataFrame()

        # Get user events for cart abandonment
        cart_events = list(
            db["userevents"].find(
                {"eventType": {"$in": ["add_to_cart", "purchase"]}},
                {"userId": 1, "eventType": 1},
            )
        )

        # Group orders by user
        user_orders: dict[str, list] = {}
        for order in orders:
            uid = str(order["user"])
            if uid not in user_orders:
                user_orders[uid] = []
            user_orders[uid].append(order)

        # Compute cart abandonment rates
        user_cart_stats: dict[str, dict] = {}
        for event in cart_events:
            uid = str(event["userId"])
            if uid not in user_cart_stats:
                user_cart_stats[uid] = {"add_to_cart": 0, "purchase": 0}
            user_cart_stats[uid][event["eventType"]] += 1

        rows = []
        for uid, uorders in user_orders.items():
            uorders.sort(key=lambda x: x.get("createdAt", now))

            dates = [o.get("createdAt", now) for o in uorders]
            amounts = [o.get("totalAmount", 0) for o in uorders]
            categories_set = set()
            for o in uorders:
                for item in o.get("items", []):
                    if item.get("name"):
                        categories_set.add(item.get("name", "")[:20])

            days_since_last = (now - dates[-1]).days if dates else 999
            total_orders = len(uorders)

            # Avg days between orders
            if len(dates) > 1:
                gaps = [(dates[i + 1] - dates[i]).days for i in range(len(dates) - 1)]
                avg_gap = np.mean(gaps)
            else:
                avg_gap = 999

            # Order frequency change (recent 30d vs earlier)
            recent_orders = [d for d in dates if d >= cutoff_30]
            older_orders = [d for d in dates if d < cutoff_30 and d >= cutoff_90]
            freq_recent = len(recent_orders) / 30 if recent_orders else 0
            freq_older = len(older_orders) / 60 if older_orders else 0
            freq_change = (
                (freq_recent - freq_older) / max(freq_older, 0.01)
            )

            avg_basket = np.mean(amounts) if amounts else 0
            recent_amounts = [
                a
                for o, a in zip(uorders, amounts)
                if o.get("createdAt", now) >= cutoff_30
            ]
            basket_change = (
                (np.mean(recent_amounts) - avg_basket) / max(avg_basket, 1)
                if recent_amounts
                else 0
            )

            # Cart abandonment rate
            cart_stats = user_cart_stats.get(uid, {"add_to_cart": 0, "purchase": 0})
            cart_adds = cart_stats.get("add_to_cart", 0)
            purchases = cart_stats.get("purchase", 0)
            abandon_rate = (
                (cart_adds - purchases) / max(cart_adds, 1)
                if cart_adds > 0
                else 0
            )

            account_age = (now - dates[0]).days if dates else 0

            rows.append(
                {
                    "user_id": uid,
                    "days_since_last_order": days_since_last,
                    "total_orders": total_orders,
                    "avg_days_between_orders": avg_gap,
                    "order_frequency_change": freq_change,
                    "avg_basket_size": avg_basket,
                    "basket_size_change": basket_change,
                    "total_spend": sum(amounts),
                    "category_breadth": len(categories_set),
                    "cart_abandonment_rate": abandon_rate,
                    "account_age_days": account_age,
                }
            )

        return pd.DataFrame(rows)

    def _generate_synthetic_users(self, n_synthetic: int = 20) -> pd.DataFrame:
        """Generate synthetic user data to augment small datasets for training."""
        np.random.seed(42)
        rows = []
        for i in range(n_synthetic):
            is_churned = i < n_synthetic // 2  # 50% churned
            if is_churned:
                rows.append({
                    "user_id": f"synthetic_{i}",
                    "days_since_last_order": np.random.randint(30, 120),
                    "total_orders": np.random.randint(1, 5),
                    "avg_days_between_orders": np.random.uniform(15, 60),
                    "order_frequency_change": np.random.uniform(-1.0, -0.1),
                    "avg_basket_size": np.random.uniform(100, 500),
                    "basket_size_change": np.random.uniform(-0.5, 0),
                    "total_spend": np.random.uniform(200, 2000),
                    "category_breadth": np.random.randint(1, 5),
                    "cart_abandonment_rate": np.random.uniform(0.3, 0.8),
                    "account_age_days": np.random.randint(60, 365),
                })
            else:
                rows.append({
                    "user_id": f"synthetic_{i}",
                    "days_since_last_order": np.random.randint(0, 14),
                    "total_orders": np.random.randint(5, 30),
                    "avg_days_between_orders": np.random.uniform(3, 14),
                    "order_frequency_change": np.random.uniform(0, 1.0),
                    "avg_basket_size": np.random.uniform(300, 1500),
                    "basket_size_change": np.random.uniform(-0.1, 0.3),
                    "total_spend": np.random.uniform(2000, 15000),
                    "category_breadth": np.random.randint(5, 20),
                    "cart_abandonment_rate": np.random.uniform(0, 0.3),
                    "account_age_days": np.random.randint(30, 365),
                })
        return pd.DataFrame(rows)

    def train(self, db):
        """Train churn prediction model. Uses heuristic labeling since we don't have explicit churn labels."""
        try:
            df = self._compute_user_features(db)

            # Augment with synthetic data if we have very few real users
            if len(df) < 10:
                synthetic = self._generate_synthetic_users(20)
                if df.empty:
                    df = synthetic
                else:
                    df = pd.concat([df, synthetic], ignore_index=True)
                print(f"[ChurnPredictor] Augmented with synthetic data, total: {len(df)} users")

            # Heuristic labeling: user is "churned" if they haven't ordered in 30+ days
            # AND their order frequency has decreased
            df["churned"] = (
                (df["days_since_last_order"] > 30) & (df["order_frequency_change"] < 0)
            ).astype(int)

            # Ensure we have both classes
            if df["churned"].nunique() < 2:
                # Force at least one sample in each class
                if df["churned"].sum() == 0:
                    df.loc[df["days_since_last_order"].idxmax(), "churned"] = 1
                else:
                    df.loc[df["days_since_last_order"].idxmin(), "churned"] = 0

            X = df[self.feature_names].fillna(0)
            y = df["churned"]

            # Scale features
            X_scaled = self.scaler.fit_transform(X)

            self.model = RandomForestClassifier(
                n_estimators=100,
                max_depth=8,
                min_samples_leaf=2,
                random_state=42,
                class_weight="balanced",
            )
            self.model.fit(X_scaled, y)
            self.is_trained = True

            accuracy = self.model.score(X_scaled, y)
            print(f"[ChurnPredictor] Trained on {len(df)} users, accuracy: {accuracy:.2f}")

        except Exception as e:
            print(f"[ChurnPredictor] Training error: {e}")
            self.is_trained = False

    def predict_all(self, db) -> list[dict]:
        """Get churn risk scores for all users."""
        df = self._compute_user_features(db)
        if df.empty:
            return []

        if not self.is_trained or self.model is None:
            # Fallback: use simple heuristic
            results = []
            for _, row in df.iterrows():
                score = min(
                    100,
                    int(
                        row["days_since_last_order"] * 2
                        + max(0, -row["order_frequency_change"]) * 30
                        + row["cart_abandonment_rate"] * 20
                    ),
                )
                results.append(
                    {
                        "user_id": row["user_id"],
                        "churn_score": score,
                        "days_since_last_order": int(row["days_since_last_order"]),
                        "total_orders": int(row["total_orders"]),
                        "action": self._recommend_action(score),
                    }
                )
            results.sort(key=lambda x: x["churn_score"], reverse=True)
            return results[:50]

        X = df[self.feature_names].fillna(0)
        X_scaled = self.scaler.transform(X)
        probabilities = self.model.predict_proba(X_scaled)[:, 1]

        results = []
        for i, (_, row) in enumerate(df.iterrows()):
            score = int(probabilities[i] * 100)
            results.append(
                {
                    "user_id": row["user_id"],
                    "churn_score": score,
                    "days_since_last_order": int(row["days_since_last_order"]),
                    "total_orders": int(row["total_orders"]),
                    "avg_basket_size": round(float(row["avg_basket_size"]), 2),
                    "action": self._recommend_action(score),
                }
            )

        results.sort(key=lambda x: x["churn_score"], reverse=True)
        return results[:50]

    def predict_user(self, db, user_id: str) -> dict:
        """Get churn risk for a specific user."""
        all_preds = self.predict_all(db)
        for pred in all_preds:
            if pred["user_id"] == user_id:
                return pred
        return {"user_id": user_id, "churn_score": 0, "action": "Active user"}

    def _recommend_action(self, score: int) -> str:
        if score >= 80:
            return "URGENT: Send personalized discount + re-engagement email"
        elif score >= 60:
            return "Send push notification with personalized recommendations"
        elif score >= 40:
            return "Include in weekly deals email campaign"
        else:
            return "No action needed — user is active"

    def save(self):
        if self.is_trained:
            path = os.path.join(MODEL_DIR, "churn_predictor.pkl")
            with open(path, "wb") as f:
                pickle.dump(
                    {
                        "model": self.model,
                        "scaler": self.scaler,
                        "is_trained": True,
                    },
                    f,
                )

    def load(self):
        path = os.path.join(MODEL_DIR, "churn_predictor.pkl")
        if os.path.exists(path):
            with open(path, "rb") as f:
                data = pickle.load(f)
                self.model = data.get("model")
                self.scaler = data.get("scaler", StandardScaler())
                self.is_trained = data.get("is_trained", False)
            print("[ChurnPredictor] Loaded model from disk")
