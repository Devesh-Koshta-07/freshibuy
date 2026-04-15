"""
Inventory Restock Predictor
Reorder point model with safety stock calculation.
Predicts when to reorder each product before it goes out of stock.
"""

import numpy as np
from datetime import datetime, timedelta
import os

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)


class InventoryRestockPredictor:
    def __init__(self):
        self.is_ready = False

    def predict(self, db) -> list[dict]:
        """
        Calculate restock urgency for all products.
        Uses reorder point formula: ROP = (avg daily sales × lead time) + safety stock
        Safety stock = Z × σ_demand × √lead_time
        """
        try:
            # Get all active products with stock info
            products = list(
                db["groceries"].find(
                    {"isActive": True},
                    {"name": 1, "category": 1, "stock": 1, "price": 1},
                )
            )

            if not products:
                return []

            # Get sales data for last 90 days
            cutoff = datetime.now() - timedelta(days=90)
            orders = list(
                db["orders"].find(
                    {"status": {"$ne": "cancelled"}, "createdAt": {"$gte": cutoff}},
                    {"items": 1, "createdAt": 1},
                )
            )

            # Calculate daily sales rate per product
            product_sales: dict[str, list[float]] = {}  # product_id -> daily quantities
            sales_by_day: dict[str, dict[str, float]] = {}

            for order in orders:
                order_date = order.get("createdAt", datetime.now()).strftime("%Y-%m-%d")
                for item in order.get("items", []):
                    pid = str(item.get("grocery", ""))
                    qty = item.get("quantity", 1)

                    if pid not in sales_by_day:
                        sales_by_day[pid] = {}
                    sales_by_day[pid][order_date] = (
                        sales_by_day[pid].get(order_date, 0) + qty
                    )

            # Convert to daily arrays
            for pid, day_sales in sales_by_day.items():
                # Include zero-sale days
                total_days = 90
                daily_values = list(day_sales.values())
                # Pad with zeros for days with no sales
                daily_values.extend([0] * (total_days - len(daily_values)))
                product_sales[pid] = daily_values

            results = []
            # Default lead time in days (configurable per supplier later)
            default_lead_time = 3
            # Z-score for 95% service level
            z_score = 1.65

            for product in products:
                pid = str(product["_id"])
                current_stock = product.get("stock", 0)
                name = product.get("name", "Unknown")
                category = product.get("category", "")

                daily_sales = product_sales.get(pid, [0])
                avg_daily_sales = float(np.mean(daily_sales))
                std_daily_sales = float(np.std(daily_sales))

                lead_time = default_lead_time

                # Safety stock = Z × σ × √lead_time
                safety_stock = z_score * std_daily_sales * np.sqrt(lead_time)

                # Reorder point = (avg daily sales × lead time) + safety stock
                reorder_point = (avg_daily_sales * lead_time) + safety_stock

                # Days until stockout
                if avg_daily_sales > 0:
                    days_until_stockout = current_stock / avg_daily_sales
                else:
                    days_until_stockout = 999

                # Recommended order quantity (30 days of supply + safety stock)
                recommended_qty = max(
                    0, int(np.ceil(avg_daily_sales * 30 + safety_stock - current_stock))
                )

                # Urgency: red / amber / green
                if current_stock <= reorder_point * 0.5 or days_until_stockout <= lead_time:
                    urgency = "red"
                    urgency_label = "Order NOW"
                elif current_stock <= reorder_point or days_until_stockout <= lead_time * 2:
                    urgency = "amber"
                    urgency_label = "Order this week"
                else:
                    urgency = "green"
                    urgency_label = "Sufficient stock"

                # Predicted stockout date
                if avg_daily_sales > 0:
                    stockout_date = (
                        datetime.now() + timedelta(days=days_until_stockout)
                    ).strftime("%Y-%m-%d")
                else:
                    stockout_date = "N/A (no recent sales)"

                results.append(
                    {
                        "product_id": pid,
                        "product_name": name,
                        "category": category,
                        "current_stock": current_stock,
                        "avg_daily_sales": round(avg_daily_sales, 2),
                        "reorder_point": round(reorder_point, 1),
                        "safety_stock": round(safety_stock, 1),
                        "days_until_stockout": round(days_until_stockout, 1),
                        "predicted_stockout_date": stockout_date,
                        "recommended_order_qty": recommended_qty,
                        "urgency": urgency,
                        "urgency_label": urgency_label,
                    }
                )

            # Sort by urgency (red first, then amber, then green)
            urgency_order = {"red": 0, "amber": 1, "green": 2}
            results.sort(key=lambda x: (urgency_order.get(x["urgency"], 3), -x.get("avg_daily_sales", 0)))

            self.is_ready = True
            return results

        except Exception as e:
            print(f"[InventoryRestock] Error: {e}")
            return []
