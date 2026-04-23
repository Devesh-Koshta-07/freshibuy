"""
FRESHIBY Marketplace Simulation — Day Engine

Simulates one day of marketplace activity with:
- User sessions, views, carts, purchases
- Demand cycles (hourly, weekly, seasonal)
- Seller price adjustments & restocking
- Inventory constraints & stockouts
- Feedback loops (popularity, trust, switching)
"""

import numpy as np
from datetime import datetime, timedelta
from collections import defaultdict


# ── Demand cycles ──
HOURLY_DEMAND = [
    0.1, 0.05, 0.03, 0.02, 0.02, 0.05,  # 0-5 AM
    0.15, 0.35, 0.55, 0.70, 0.60, 0.45,  # 6-11 AM
    0.40, 0.35, 0.30, 0.35, 0.45, 0.65,  # 12-5 PM
    0.80, 0.90, 1.00, 0.75, 0.50, 0.25,  # 6-11 PM
]

WEEKDAY_MULTIPLIER = [1.0, 0.95, 0.90, 0.92, 1.05, 1.15, 1.25]  # Mon-Sun

# Festival spikes (day_of_year → multiplier)
FESTIVAL_DAYS = {
    14: 1.6,  # Makar Sankranti
    26: 1.4,  # Republic Day
    45: 1.5,  # Holi region
    75: 1.3,  # Ugadi
    90: 1.2,  # End of quarter
}

CATEGORY_TIME_AFFINITY = {
    "Dairy & Eggs": [0, 1, 2, 3, 4, 5, 6, 7, 8],  # Morning
    "Snacks & Cookies": [14, 15, 16, 17, 18, 19, 20],  # Afternoon/evening
    "Beverages & Juices": [10, 11, 12, 13, 14, 15, 16],  # Midday
    "Instant & Ready-to-Eat": [19, 20, 21, 22, 23],  # Late night
}


def get_demand_multiplier(day_num, hour, day_of_week):
    """Combined demand multiplier from all temporal signals."""
    hourly = HOURLY_DEMAND[hour]
    weekly = WEEKDAY_MULTIPLIER[day_of_week]
    festival = FESTIVAL_DAYS.get(day_num, 1.0)

    # Viral spike: small random chance per day
    viral = 1.0
    if np.random.random() < 0.02:  # 2% chance
        viral = np.random.uniform(1.3, 2.0)

    return hourly * weekly * festival * viral


def simulate_day(day_num, date, users, sellers, products, rng,
                 transactions, inventory_logs, price_history, daily_metrics):
    """Simulate all marketplace activity for a single day."""

    day_of_week = date.weekday()
    day_transactions = []
    day_views = 0
    day_carts = 0
    day_gmv = 0.0

    # Build city→product index for fast lookup
    city_products = defaultdict(list)
    for p in products:
        if p["is_active"] and p["stock"] > 0:
            city_products[p["city"]].append(p)

    # Build seller lookup
    seller_map = {s["seller_id"]: s for s in sellers}

    # ── Phase 1: User Sessions ──
    active_users = [u for u in users if u["is_active"] and u["join_date"] <= date.isoformat()]

    for user in active_users:
        # Session probability based on frequency + day multiplier
        base_prob = min(0.95, user["session_frequency"] / 7.0)
        day_mult = WEEKDAY_MULTIPLIER[day_of_week]
        session_prob = base_prob * day_mult

        if rng.random() > session_prob:
            continue

        # Pick session hour (weighted by demand curve)
        hour_probs = np.array(HOURLY_DEMAND, dtype=float)
        hour_probs /= hour_probs.sum()
        session_hour = rng.choice(24, p=hour_probs)

        session_time = date.replace(hour=session_hour, minute=rng.integers(60))
        demand_mult = get_demand_multiplier(day_num, session_hour, day_of_week)

        # Available products in user's city
        available = city_products.get(user["city"], [])
        if not available:
            continue

        # ── Product Views (2-15 per session) ──
        n_views = int(np.clip(rng.lognormal(1.5, 0.6), 2, 15))

        # Score products by user preference alignment
        scores = []
        for p in available:
            cat_idx = _cat_index(p["category"])
            pref_score = user["category_preferences"][cat_idx] if cat_idx >= 0 else 0.1

            # Popularity boost (feedback loop)
            pop_boost = min(3.0, 1.0 + np.log1p(p["purchases"]) * 0.1)

            # Price alignment
            price_val = float(p["current_price"])
            price_score = 1.0 if not user["price_sensitivity"] else (
                1.0 - user["price_sensitivity"] * (price_val / 500)
            )

            # Discount attraction
            disc_boost = 1.0 + (p["discount_percent"] / 100) * user["price_sensitivity"]

            # Time affinity
            time_boost = 1.0
            if p["category"] in CATEGORY_TIME_AFFINITY:
                if session_hour in CATEGORY_TIME_AFFINITY[p["category"]]:
                    time_boost = 1.4

            total = max(0.01, pref_score * pop_boost * price_score * disc_boost * time_boost * demand_mult)
            scores.append(total)

        scores = np.array(scores)
        scores /= scores.sum()

        viewed_indices = rng.choice(len(available), size=min(n_views, len(available)),
                                     replace=False, p=scores)
        viewed_products = [available[i] for i in viewed_indices]
        day_views += len(viewed_products)

        for vp in viewed_products:
            vp["views"] += 1

        # ── Cart Decision ──
        cart_items = []
        for vp in viewed_products:
            # Conversion probability
            base_conv = 0.15 * demand_mult

            # Seller trust (feedback loop)
            seller = seller_map.get(vp["seller_id"])
            trust_boost = 1.0
            if seller:
                trust_boost = 0.7 + seller["reliability_score"] * 0.5

            # Brand loyalty effect
            if user["total_orders"] > 0 and rng.random() < user["brand_loyalty"]:
                base_conv *= 1.3

            # Impulse purchase
            if user["is_impulse_buyer"] and rng.random() < 0.3:
                base_conv *= 1.5

            # Stock scarcity urgency
            if vp["stock"] < 5:
                base_conv *= 1.2

            conv_prob = min(0.85, base_conv * trust_boost)

            if rng.random() < conv_prob:
                qty = 1
                if user["is_bulk_buyer"]:
                    qty = int(rng.choice([3, 5, 10], p=[0.5, 0.35, 0.15]))
                qty = min(qty, vp["stock"])

                if qty > 0:
                    cart_items.append({"product": vp, "quantity": qty})
                    day_carts += 1

        if not cart_items:
            continue

        # ── Cart Abandonment ──
        if rng.random() < 0.25:  # 25% abandonment rate
            continue

        # ── Purchase ──
        order_total = 0.0
        order_items = []

        for ci in cart_items:
            p = ci["product"]
            qty = min(ci["quantity"], p["stock"])
            if qty <= 0:
                continue  # Stockout during session

            item_price = float(p["current_price"])
            disc = p["discount_percent"]
            effective_price = round(item_price * (1 - disc / 100), 2)
            line_total = round(effective_price * qty, 2)

            # Update product state
            p["stock"] -= qty
            p["purchases"] += qty
            p["popularity_score"] = round(p["popularity_score"] + 0.01 * qty, 3)

            order_items.append({
                "product_id": p["product_id"],
                "name": p["name"],
                "category": p["category"],
                "quantity": qty,
                "unit_price": effective_price,
                "line_total": line_total,
                "seller_id": p["seller_id"],
            })
            order_total += line_total

            # Inventory log
            inventory_logs.append({
                "product_id": p["product_id"],
                "seller_id": p["seller_id"],
                "event": "sale",
                "quantity_change": -qty,
                "stock_after": p["stock"],
                "timestamp": session_time.isoformat(),
                "day": day_num,
            })

        if not order_items:
            continue

        # Record transaction
        txn = {
            "transaction_id": f"T{day_num:03d}_{len(day_transactions):05d}",
            "user_id": user["user_id"],
            "items": order_items,
            "total_amount": round(order_total, 2),
            "item_count": sum(i["quantity"] for i in order_items),
            "timestamp": session_time.isoformat(),
            "day": day_num,
            "hour": session_hour,
            "day_of_week": day_of_week,
            "city": user["city"],
        }
        day_transactions.append(txn)
        day_gmv += order_total

        # Update user state (evolution)
        user["total_orders"] += 1
        user["total_spent"] += order_total
        user["last_active"] = session_time.isoformat()

        # Preference shift: boost categories just purchased
        for oi in order_items:
            ci = _cat_index(oi["category"])
            if ci >= 0:
                user["category_preferences"][ci] = min(
                    0.5, user["category_preferences"][ci] + 0.005
                )
        # Renormalize
        psum = sum(user["category_preferences"])
        if psum > 0:
            user["category_preferences"] = [p / psum for p in user["category_preferences"]]

        # Brand loyalty grows with repeat purchases
        user["brand_loyalty"] = min(0.95, user["brand_loyalty"] + 0.002)

        # Update seller metrics
        for oi in order_items:
            s = seller_map.get(oi["seller_id"])
            if s:
                s["total_orders"] += 1
                s["revenue"] += oi["line_total"]

    transactions.extend(day_transactions)

    # ── Phase 2: Seller Adaptation (end of day) ──
    for seller in sellers:
        if not seller["is_active"]:
            continue

        seller_products = [p for p in products if p["seller_id"] == seller["seller_id"]]

        for p in seller_products:
            # Restock if below threshold and restock day
            if day_num % seller["restock_frequency_days"] == 0:
                if p["stock"] < p["max_stock"] * 0.3:
                    restock_qty = int(p["max_stock"] * rng.uniform(0.5, 0.8)) - p["stock"]
                    if restock_qty > 0:
                        p["stock"] += restock_qty
                        # Reset shelf life
                        p["expires_at"] = (date + timedelta(
                            days=p["shelf_life_days"]
                        )).isoformat()

                        inventory_logs.append({
                            "product_id": p["product_id"],
                            "seller_id": seller["seller_id"],
                            "event": "restock",
                            "quantity_change": restock_qty,
                            "stock_after": p["stock"],
                            "timestamp": date.replace(hour=5).isoformat(),
                            "day": day_num,
                        })

            # Price adjustment based on demand
            if p["purchases"] > 0 and day_num % 3 == 0:
                demand_ratio = p["purchases"] / max(1, p["views"]) if p["views"] > 0 else 0
                old_price = p["current_price"]

                if demand_ratio > 0.3 and p["stock"] < 10:
                    # High demand + low stock → price up
                    p["current_price"] = round(min(
                        p["base_price"] * 1.4,
                        p["current_price"] * rng.uniform(1.02, 1.08)
                    ), 0)
                elif demand_ratio < 0.05 and p["stock"] > p["max_stock"] * 0.7:
                    # Low demand + high stock → discount
                    p["current_price"] = round(max(
                        p["cost_price"] * 1.05,
                        p["current_price"] * rng.uniform(0.92, 0.98)
                    ), 0)
                    p["discount_percent"] = min(30, p["discount_percent"] + rng.integers(2, 8))

                if p["current_price"] != old_price:
                    price_history.append({
                        "product_id": p["product_id"],
                        "seller_id": seller["seller_id"],
                        "old_price": old_price,
                        "new_price": p["current_price"],
                        "reason": "demand_adjustment",
                        "timestamp": date.replace(hour=23).isoformat(),
                        "day": day_num,
                    })

            # Expire products past shelf life
            if p["expires_at"] and p["expires_at"] <= date.isoformat():
                if p["stock"] > 0:
                    waste = p["stock"]
                    p["stock"] = 0
                    p["is_active"] = False
                    inventory_logs.append({
                        "product_id": p["product_id"],
                        "seller_id": seller["seller_id"],
                        "event": "expired",
                        "quantity_change": -waste,
                        "stock_after": 0,
                        "timestamp": date.isoformat(),
                        "day": day_num,
                    })

        # Seller fulfillment speed improvement over time
        if seller["total_orders"] > 50:
            seller["fulfillment_speed_hours"] = max(
                0.5, seller["fulfillment_speed_hours"] * 0.998
            )

    # ── Phase 3: User Churn & New Users ──
    for user in users:
        if not user["is_active"]:
            continue
        days_inactive = (date - datetime.fromisoformat(user["last_active"])).days
        if days_inactive > 14:
            churn_roll = rng.random()
            if churn_roll < user["churn_probability"] * (days_inactive / 14):
                user["is_active"] = False

    # New users joining (2-8 per day, growing over time)
    n_new = int(rng.poisson(3 + day_num * 0.05))
    # (New users are added by the main loop using entities.generate_users)

    # ── Daily Metrics ──
    active_count = sum(1 for u in users if u["is_active"])
    top_products = sorted(products, key=lambda p: p["purchases"], reverse=True)[:10]

    metrics = {
        "day": day_num,
        "date": date.isoformat(),
        "gmv": round(day_gmv, 2),
        "transactions": len(day_transactions),
        "views": day_views,
        "carts": day_carts,
        "conversion_rate": round(
            len(day_transactions) / max(1, day_carts) * 100, 2
        ) if day_carts > 0 else 0,
        "active_users": active_count,
        "total_users": len(users),
        "avg_order_value": round(
            day_gmv / max(1, len(day_transactions)), 2
        ),
        "top_product": top_products[0]["name"] if top_products else "",
        "stockouts": sum(1 for p in products if p["is_active"] and p["stock"] == 0),
    }
    daily_metrics.append(metrics)

    return n_new


def _cat_index(category):
    """Get index of category in CATEGORIES list."""
    from .entities import CATEGORIES
    try:
        return CATEGORIES.index(category)
    except ValueError:
        return -1
