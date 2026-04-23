"""
FRESHIBY Fraud Detection Engine

Isolation Forest anomaly detection model operating in real-time on:
- Demand upvotes (fake upvotes, velocity anomalies, IP dedup)
- Orders (unusual patterns, address fraud)
- Refund requests (refund abuse detection)

Rules + ML hybrid approach:
  1. Rule-based checks (fast, deterministic)
  2. Isolation Forest anomaly scoring (catches novel fraud patterns)
  3. Auto-actions: block, flag, alert Super Admin
"""

import numpy as np
import os
import pickle
from datetime import datetime, timedelta

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)

MODEL_PATH = os.path.join(MODEL_DIR, "fraud_detection.pkl")

# Thresholds
ANOMALY_SCORE_THRESHOLD = 0.85  # Above this = auto-block
NEW_ACCOUNT_DAYS = 3  # Accounts younger than this get scrutiny
MAX_UPVOTES_PER_IP = 5  # Per request
VELOCITY_ALERT_THRESHOLD = 30  # Upvotes per hour on single request
REFUND_ABUSE_THRESHOLD = 0.08  # 8% refund rate


class FraudDetector:
    def __init__(self):
        self.model = None
        self.is_trained = False

    def train(self, db):
        """
        Train Isolation Forest on user behavior features.
        Uses order history, upvote patterns, and refund data.
        """
        try:
            from sklearn.ensemble import IsolationForest

            cutoff = datetime.now() - timedelta(days=90)

            # Get user activity data
            users = list(
                db["users"].find(
                    {},
                    {
                        "_id": 1,
                        "createdAt": 1,
                        "role": 1,
                        "policyViolations": 1,
                    },
                )
            )

            orders = list(
                db["orders"].find(
                    {"createdAt": {"$gte": cutoff}},
                    {"user": 1, "status": 1, "totalAmount": 1, "createdAt": 1},
                )
            )

            upvotes = list(
                db["demandupvotes"].find(
                    {"createdAt": {"$gte": cutoff}},
                    {"userId": 1, "requestId": 1, "createdAt": 1},
                )
            )

            if len(users) < 10:
                print("[FraudDetector] Insufficient data, using rules only")
                self.is_trained = True
                return

            X = []
            user_ids = []

            for user in users:
                uid = str(user["_id"])
                created = user.get("createdAt", datetime.now())
                account_age_days = max(
                    1, (datetime.now() - created).days if isinstance(created, datetime) else 30
                )

                # Count user's orders
                user_orders = [o for o in orders if str(o.get("user", "")) == uid]
                order_count = len(user_orders)
                cancelled_count = sum(
                    1 for o in user_orders if o.get("status") == "cancelled"
                )
                total_spent = sum(
                    float(o.get("totalAmount", 0)) for o in user_orders
                )

                # Count user's upvotes
                user_upvotes = [u for u in upvotes if str(u.get("userId", "")) == uid]
                upvote_count = len(user_upvotes)

                # Upvote velocity (upvotes per day)
                upvote_velocity = upvote_count / max(1, min(account_age_days, 90))

                # Cancel rate
                cancel_rate = (
                    cancelled_count / order_count if order_count > 0 else 0
                )

                # Average order value
                avg_order = total_spent / order_count if order_count > 0 else 0

                features = [
                    account_age_days,
                    order_count,
                    cancelled_count,
                    cancel_rate,
                    total_spent,
                    avg_order,
                    upvote_count,
                    upvote_velocity,
                    user.get("policyViolations", 0),
                ]

                X.append(features)
                user_ids.append(uid)

            if len(X) < 10:
                self.is_trained = True
                return

            X = np.array(X)

            self.model = IsolationForest(
                n_estimators=100,
                contamination=0.05,  # Expect ~5% anomalies
                random_state=42,
                n_jobs=-1,
            )
            self.model.fit(X)
            self.is_trained = True
            print(f"[FraudDetector] Trained on {len(X)} users")

        except Exception as e:
            print(f"[FraudDetector] Training error: {e}")
            self.is_trained = True

    def check_upvote(self, data: dict) -> dict:
        """
        Check if an upvote is legitimate.

        Args:
            data: {
                "user_id": str,
                "request_id": str,
                "account_age_days": int,
                "ip_address": str,
                "ip_upvote_count": int,  # upvotes from same IP on this request
                "request_velocity": int,  # upvotes/hour on this request
                "user_upvote_count": int,
                "user_order_count": int,
            }

        Returns:
            {
                "allowed": bool,
                "reason": str,
                "action": "allow" | "block" | "flag" | "alert",
                "score": float,
            }
        """
        checks = []
        action = "allow"
        score = 0.0

        # Rule 1: Account age check
        account_age = data.get("account_age_days", 0)
        if account_age < NEW_ACCOUNT_DAYS:
            checks.append(f"Account too new ({account_age} days)")
            action = "block"
            score = 0.9

        # Rule 2: IP deduplication
        ip_count = data.get("ip_upvote_count", 0)
        if ip_count > MAX_UPVOTES_PER_IP:
            checks.append(f"IP dedup: {ip_count} upvotes from same IP")
            action = "block"
            score = max(score, 0.85)

        # Rule 3: Velocity anomaly
        velocity = data.get("request_velocity", 0)
        if velocity > VELOCITY_ALERT_THRESHOLD:
            checks.append(f"Velocity anomaly: {velocity}/hour")
            action = "alert"
            score = max(score, 0.75)

        # Rule 4: ML anomaly scoring
        if self.model is not None and action == "allow":
            features = np.array(
                [
                    [
                        account_age,
                        data.get("user_order_count", 0),
                        0,  # cancelled count
                        0,  # cancel rate
                        0,  # total spent
                        0,  # avg order
                        data.get("user_upvote_count", 0),
                        data.get("user_upvote_count", 0) / max(1, account_age),
                        0,  # violations
                    ]
                ]
            )

            anomaly_score_raw = self.model.decision_function(features)[0]
            # Convert: more negative = more anomalous → normalize to 0-1
            normalized = max(0, min(1, 0.5 - anomaly_score_raw))
            score = max(score, normalized)

            if normalized > ANOMALY_SCORE_THRESHOLD:
                checks.append(
                    f"ML anomaly score: {normalized:.2f} (threshold: {ANOMALY_SCORE_THRESHOLD})"
                )
                action = "alert"

        allowed = action == "allow"
        reason = " | ".join(checks) if checks else "passed all checks"

        return {
            "allowed": allowed,
            "reason": reason,
            "action": action,
            "score": round(score, 3),
        }

    def check_refund(self, data: dict) -> dict:
        """
        Check if a store has suspicious refund patterns.

        Args:
            data: {
                "store_id": str,
                "total_orders": int,
                "refunded_orders": int,
                "refund_amount_total": float,
                "gross_amount_total": float,
            }

        Returns:
            {
                "flagged": bool,
                "refund_rate": float,
                "action": "none" | "suspend_boost" | "reduce_visibility" | "manual_review",
                "reason": str,
            }
        """
        total = data.get("total_orders", 0)
        refunded = data.get("refunded_orders", 0)

        if total == 0:
            return {
                "flagged": False,
                "refund_rate": 0,
                "action": "none",
                "reason": "No orders",
            }

        refund_rate = refunded / total

        if refund_rate > 0.15:  # > 15%
            return {
                "flagged": True,
                "refund_rate": round(refund_rate * 100, 1),
                "action": "manual_review",
                "reason": f"Critical refund rate: {refund_rate*100:.1f}% (3+ flags in 30 days triggers visibility reduction)",
            }
        elif refund_rate > REFUND_ABUSE_THRESHOLD:  # > 8%
            return {
                "flagged": True,
                "refund_rate": round(refund_rate * 100, 1),
                "action": "suspend_boost",
                "reason": f"Refund rate {refund_rate*100:.1f}% exceeds {REFUND_ABUSE_THRESHOLD*100}% threshold. Demand Boost auto-suspended.",
            }
        else:
            return {
                "flagged": False,
                "refund_rate": round(refund_rate * 100, 1),
                "action": "none",
                "reason": "Within acceptable range",
            }

    def check_order(self, data: dict) -> dict:
        """
        Check an order for fraud signals.

        Args:
            data: {
                "user_id": str,
                "order_amount": float,
                "account_age_days": int,
                "user_order_count": int,
                "address": str,
            }

        Returns:
            {"flagged": bool, "reason": str, "score": float}
        """
        flags = []
        score = 0.0

        # High value order from new account
        amount = data.get("order_amount", 0)
        age = data.get("account_age_days", 0)
        order_count = data.get("user_order_count", 0)

        if amount > 5000 and age < 2 and order_count == 0:
            flags.append("High-value first order from new account")
            score = 0.7

        # Address validation (basic monkey-typing detection)
        address = data.get("address", "")
        if address and len(address) < 10:
            flags.append("Suspiciously short address")
            score = max(score, 0.6)

        if address and len(set(address.lower())) < 4:
            flags.append("Repetitive characters in address (potential monkey typing)")
            score = max(score, 0.8)

        return {
            "flagged": len(flags) > 0,
            "reason": " | ".join(flags) if flags else "Clean",
            "score": round(score, 3),
        }

    def save(self):
        try:
            with open(MODEL_PATH, "wb") as f:
                pickle.dump({"model": self.model}, f)
            print("[FraudDetector] Model saved")
        except Exception as e:
            print(f"[FraudDetector] Save error: {e}")

    def load(self):
        try:
            if os.path.exists(MODEL_PATH):
                with open(MODEL_PATH, "rb") as f:
                    data = pickle.load(f)
                self.model = data.get("model")
                self.is_trained = True
                print("[FraudDetector] Model loaded")
        except Exception as e:
            print(f"[FraudDetector] Load error: {e}")
