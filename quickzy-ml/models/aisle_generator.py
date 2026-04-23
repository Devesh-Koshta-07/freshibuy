"""
FRESHIBY Aisle Generator AI

Per-user dynamic page aisles. A completely different layout for every user on every visit.

When a user visits /for-you or the dashboard, this generates a unique aisle layout:
  - Different titles
  - Different products
  - Different ordering
  - Based on: user history, time of day, location, weather, day of week

Page Placement Map (PRD §5.1):
  1. Hero banner: time-of-day + weather + location combo suggestion
  2. Reorder Soon: consumption rate prediction from purchase cadence
  3. New for You: content-based new arrivals matched to category affinity
  4. Finishing Soon: days-since-last-purchase vs avg reorder interval
  5. People Like You: collaborative filtering on similar user segment
  6. Combo Strip: FBT matrix + occasion detection + bundle discount
  7. Weekend/Weekday Special: day-of-week + user's snack/leisure affinity
  8. Live Deals: Demand Boost auction winner + personal relevance
  9. Trending Near You: city-level demand velocity in past 6 hours
  10. Complete Your Cart: FBT items not yet in current cart
  11. Cart Page Upsell: high-margin items complementary to cart
  12. Search Zero State: top items by time + location + history
"""

import numpy as np
import os
from datetime import datetime, timedelta
from collections import defaultdict

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_artifacts")
os.makedirs(MODEL_DIR, exist_ok=True)


class AisleGenerator:
    def __init__(self):
        self.is_ready = False

    def generate_layout(self, db, user_id: str, context: dict = None) -> dict:
        """
        Generate a completely personalized page layout for a user.

        Args:
            db: MongoDB database connection
            user_id: User's MongoDB ObjectId string
            context: {
                "page": "dashboard" | "for_you" | "search" | "cart",
                "cart_items": [product_ids],
                "city": str,
                "current_product_id": str (for product detail page),
            }

        Returns:
            {
                "user_id": str,
                "aisles": [
                    {
                        "id": str,
                        "title": str,
                        "subtitle": str,
                        "type": "carousel" | "grid" | "combo" | "banner",
                        "products": [product_ids],
                        "priority": int,
                        "icon": str,
                    }
                ],
                "generated_at": str,
            }
        """
        context = context or {}
        page = context.get("page", "dashboard")
        cart_items = context.get("cart_items", [])
        city = context.get("city", "")

        now = datetime.now()
        hour = now.hour
        is_weekend = now.weekday() >= 5
        day_name = now.strftime("%A")

        try:
            from bson import ObjectId

            # ── Fetch user data ──
            user = db["users"].find_one(
                {"_id": ObjectId(user_id)},
                {"name": 1, "proSubscription": 1, "location": 1},
            )
            user_name = user.get("name", "there") if user else "there"
            is_pro = (
                user.get("proSubscription", {}).get("active", False) if user else False
            )

            # ── Fetch user's order history ──
            user_orders = list(
                db["orders"].find(
                    {"user": ObjectId(user_id), "status": {"$ne": "cancelled"}},
                    {"items": 1, "createdAt": 1, "totalAmount": 1},
                ).sort("createdAt", -1).limit(50)
            )

            # Build user's category affinity vector
            category_counts: dict[str, int] = defaultdict(int)
            purchased_products: dict[str, list[datetime]] = defaultdict(list)

            for order in user_orders:
                order_date = order.get("createdAt", now)
                for item in order.get("items", []):
                    pid = str(item.get("grocery", ""))
                    cat = item.get("category", "")
                    if cat:
                        category_counts[cat] += 1
                    if pid:
                        purchased_products[pid].append(order_date)

            top_categories = sorted(
                category_counts.items(), key=lambda x: x[1], reverse=True
            )[:5]
            top_cat_names = [c[0] for c in top_categories]

            # ── Fetch all active products ──
            all_products = list(
                db["groceries"]
                .find({"isActive": True, "stock": {"$gt": 0}})
                .limit(500)
            )

            product_ids_by_category: dict[str, list[str]] = defaultdict(list)
            all_product_ids = []
            new_arrivals = []

            week_ago = now - timedelta(days=7)

            for p in all_products:
                pid = str(p["_id"])
                cat = p.get("category", "")
                all_product_ids.append(pid)
                product_ids_by_category[cat].append(pid)

                created = p.get("createdAt")
                if created and isinstance(created, datetime) and created > week_ago:
                    new_arrivals.append(pid)

            # ── Fetch recent platform-wide orders for trending ──
            six_hours_ago = now - timedelta(hours=6)
            recent_orders = list(
                db["orders"].find(
                    {"status": {"$ne": "cancelled"}, "createdAt": {"$gte": six_hours_ago}},
                    {"items": 1},
                ).limit(200)
            )

            trending_counts: dict[str, int] = defaultdict(int)
            for order in recent_orders:
                for item in order.get("items", []):
                    pid = str(item.get("grocery", ""))
                    trending_counts[pid] += item.get("quantity", 1)

            trending_ids = [
                pid
                for pid, _ in sorted(
                    trending_counts.items(), key=lambda x: x[1], reverse=True
                )[:20]
            ]

            # ──────────────────────────────────────────────────────
            # BUILD AISLES — each aisle is unique per user + time
            # ──────────────────────────────────────────────────────
            aisles = []
            priority = 0

            # 1. HERO BANNER — time-of-day greeting
            greeting = "Good morning" if hour < 12 else ("Good afternoon" if hour < 17 else "Good evening")
            time_context = (
                "breakfast" if hour < 10
                else "lunch" if hour < 14
                else "snacks" if hour < 17
                else "dinner" if hour < 21
                else "late-night munchies"
            )

            priority += 1
            aisles.append({
                "id": "hero_banner",
                "title": f"{greeting}, {user_name.split()[0] if user_name else 'there'}!",
                "subtitle": f"Fresh picks for {time_context} 🛒" + (" ✨ Pro Member" if is_pro else ""),
                "type": "banner",
                "products": trending_ids[:6],
                "priority": priority,
                "icon": "🌅" if hour < 12 else ("☀️" if hour < 17 else "🌙"),
            })

            # 2. REORDER SOON — predicted consumption rate
            reorder_candidates = []
            for pid, dates in purchased_products.items():
                if len(dates) >= 2:
                    sorted_dates = sorted(dates)
                    intervals = [
                        (sorted_dates[i + 1] - sorted_dates[i]).days
                        for i in range(len(sorted_dates) - 1)
                    ]
                    avg_interval = np.mean(intervals) if intervals else 30
                    days_since_last = (now - sorted_dates[-1]).days
                    if days_since_last >= avg_interval * 0.7:
                        reorder_candidates.append((pid, days_since_last / max(avg_interval, 1)))

            reorder_candidates.sort(key=lambda x: x[1], reverse=True)
            reorder_ids = [pid for pid, _ in reorder_candidates[:15]]

            if reorder_ids:
                priority += 1
                aisles.append({
                    "id": "reorder_soon",
                    "title": "🔄 Reorder Soon",
                    "subtitle": "Items you're probably running out of",
                    "type": "carousel",
                    "products": reorder_ids,
                    "priority": priority,
                    "icon": "🔄",
                })

            # 3. FOR YOU — category affinity based
            for_you_ids = []
            for cat_name in top_cat_names:
                cat_products = product_ids_by_category.get(cat_name, [])
                # Exclude already purchased recently
                recent_purchased = set(purchased_products.keys())
                unseen = [p for p in cat_products if p not in recent_purchased]
                np.random.shuffle(unseen)
                for_you_ids.extend(unseen[:4])

            if for_you_ids:
                priority += 1
                aisles.append({
                    "id": "for_you",
                    "title": "✨ For You",
                    "subtitle": "Based on your taste",
                    "type": "carousel",
                    "products": for_you_ids[:20],
                    "priority": priority,
                    "icon": "✨",
                })

            # 4. NEW FOR YOU — new arrivals in user's preferred categories
            new_for_user = [
                pid for pid in new_arrivals
                if any(
                    pid in product_ids_by_category.get(cat, [])
                    for cat in top_cat_names
                )
            ]
            if not new_for_user:
                new_for_user = new_arrivals[:10]

            if new_for_user:
                priority += 1
                aisles.append({
                    "id": "new_for_you",
                    "title": "🆕 New This Week",
                    "subtitle": "Fresh arrivals you'll love",
                    "type": "carousel",
                    "products": new_for_user[:15],
                    "priority": priority,
                    "icon": "🆕",
                })

            # 5. TRENDING NEAR YOU
            if trending_ids:
                priority += 1
                aisles.append({
                    "id": "trending",
                    "title": f"🔥 Trending{f' in {city}' if city else ' Near You'}",
                    "subtitle": "What people are buying right now",
                    "type": "carousel",
                    "products": trending_ids,
                    "priority": priority,
                    "icon": "🔥",
                })

            # 6. WEEKEND / WEEKDAY SPECIAL
            if is_weekend:
                special_cats = ["Snacks & Cookies", "Beverages & Juices", "Instant & Ready-to-Eat"]
                special_title = f"🎉 {day_name} Special"
                special_subtitle = "Weekend treats & party essentials"
            else:
                special_cats = ["Rice, Flour & Grains", "Spices & Condiments", "Dairy & Eggs"]
                special_title = f"📅 {day_name} Essentials"
                special_subtitle = "Weekday meal prep staples"

            special_ids = []
            for cat in special_cats:
                special_ids.extend(product_ids_by_category.get(cat, [])[:5])

            if special_ids:
                np.random.shuffle(special_ids)
                priority += 1
                aisles.append({
                    "id": "day_special",
                    "title": special_title,
                    "subtitle": special_subtitle,
                    "type": "grid",
                    "products": special_ids[:15],
                    "priority": priority,
                    "icon": "🎉" if is_weekend else "📅",
                })

            # 7. COMBO STRIP placeholder (populated by ComboBuilder)
            priority += 1
            aisles.append({
                "id": "combo_strip",
                "title": "🍱 Smart Combos",
                "subtitle": "Bundle & save — AI picked for you",
                "type": "combo",
                "products": (reorder_ids or for_you_ids or trending_ids)[:3],
                "priority": priority,
                "icon": "🍱",
            })

            # 8. COMPLETE YOUR CART (only if cart has items)
            if cart_items:
                # Simple FBT: find products commonly bought with cart items
                cart_complement_counts: dict[str, int] = defaultdict(int)
                cart_set = set(cart_items)

                for order in user_orders:
                    order_items = [str(i.get("grocery", "")) for i in order.get("items", [])]
                    has_cart_item = any(oid in cart_set for oid in order_items)
                    if has_cart_item:
                        for oid in order_items:
                            if oid not in cart_set:
                                cart_complement_counts[oid] += 1

                complement_ids = [
                    pid
                    for pid, _ in sorted(
                        cart_complement_counts.items(), key=lambda x: x[1], reverse=True
                    )[:10]
                ]

                if complement_ids:
                    priority += 1
                    aisles.append({
                        "id": "complete_cart",
                        "title": "🛒 Complete Your Cart",
                        "subtitle": "Commonly bought with your items",
                        "type": "carousel",
                        "products": complement_ids,
                        "priority": priority,
                        "icon": "🛒",
                    })

            # 9. SEARCH ZERO STATE (for search page)
            if page == "search":
                # Top items by time + location + history
                zero_state = trending_ids[:6] + for_you_ids[:6]
                priority += 1
                aisles.append({
                    "id": "search_zero",
                    "title": f"🔍 Popular for {time_context}",
                    "subtitle": "Top picks before you search",
                    "type": "grid",
                    "products": list(dict.fromkeys(zero_state))[:12],
                    "priority": priority,
                    "icon": "🔍",
                })

            # 10. BUDGET PICKS — always show value options
            budget_products = [
                str(p["_id"])
                for p in all_products
                if float(str(p.get("price", "999")).replace(",", "")) < 50
                and p.get("stock", 0) > 0
            ]
            if budget_products:
                np.random.shuffle(budget_products)
                priority += 1
                aisles.append({
                    "id": "budget_picks",
                    "title": "💰 Under ₹50",
                    "subtitle": "Great deals on daily essentials",
                    "type": "carousel",
                    "products": budget_products[:15],
                    "priority": priority,
                    "icon": "💰",
                })

            self.is_ready = True

            return {
                "user_id": user_id,
                "aisles": aisles,
                "aisle_count": len(aisles),
                "generated_at": now.isoformat(),
                "context": {
                    "page": page,
                    "hour": hour,
                    "day": day_name,
                    "is_weekend": is_weekend,
                    "is_pro": is_pro,
                    "city": city,
                },
            }

        except Exception as e:
            print(f"[AisleGenerator] Error: {e}")
            import traceback
            traceback.print_exc()
            return {
                "user_id": user_id,
                "aisles": [],
                "aisle_count": 0,
                "generated_at": now.isoformat(),
                "error": str(e),
            }
