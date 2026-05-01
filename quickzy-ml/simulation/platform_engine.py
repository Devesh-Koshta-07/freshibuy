"""
FRESHIBY Platform Behavior Engine

Simulates ALL user behaviors beyond basic shopping:
- Demand requests (what users want but can't find)
- Upvotes / downvotes on demand requests
- DGP (Demand Genome Points) earning & tracking
- Demand cluster auto-formation
- Seller bidding on clusters
- Reviews & ratings on orders
- Group buy participation
- Commerce pool accumulation & dividends
"""

import numpy as np
from datetime import datetime, timedelta
from collections import defaultdict

# ── Demand Categories (what people request) ──
DEMAND_CATEGORIES = [
    "grocery/fruits-vegetables", "grocery/dairy-eggs", "grocery/meat-seafood",
    "grocery/bakery-bread", "grocery/beverages", "grocery/snacks-chips",
    "grocery/rice-atta-dal", "grocery/oil-ghee", "grocery/masala-spices",
    "grocery/organic-health", "grocery/baby-care", "grocery/cleaning",
]

DEMAND_TITLES = {
    "grocery/fruits-vegetables": ["Fresh Avocados", "Organic Spinach", "Dragon Fruit", "Jackfruit", "Fresh Herbs Bundle", "Sweet Corn", "Cherry Tomatoes", "Baby Carrots"],
    "grocery/dairy-eggs": ["A2 Cow Milk", "Greek Yogurt", "Free Range Eggs", "Artisan Cheese", "Oat Milk", "Buffalo Mozzarella", "Probiotic Curd", "Flavored Lassi"],
    "grocery/meat-seafood": ["Fresh Salmon Fillet", "Organic Chicken", "Prawns Large", "Mutton Keema", "Fish Tikka Ready", "Lamb Chops", "Surmai Steaks"],
    "grocery/bakery-bread": ["Sourdough Loaf", "Multigrain Bread", "Croissants Fresh", "Banana Bread", "Focaccia", "Gluten Free Bread", "Brioche Buns"],
    "grocery/beverages": ["Cold Brew Coffee", "Kombucha", "Fresh Sugarcane Juice", "Coconut Water Pack", "Matcha Latte Mix", "Protein Shakes"],
    "grocery/snacks-chips": ["Quinoa Chips", "Makhana Roasted", "Trail Mix Premium", "Dark Chocolate 72%", "Dried Mango Strips", "Seaweed Snacks"],
    "grocery/rice-atta-dal": ["Basmati Aged 2yr", "Red Rice Organic", "Quinoa Indian", "Moong Dal Premium", "Millets Variety Pack", "Rajma Jammu"],
    "grocery/oil-ghee": ["Cold Pressed Coconut Oil", "A2 Desi Ghee", "Avocado Oil", "Extra Virgin Olive Oil", "Mustard Oil Kachi Ghani", "Flaxseed Oil"],
    "grocery/masala-spices": ["Kashmir Saffron", "Black Truffle Salt", "Smoked Paprika", "Garam Masala Artisan", "Vanilla Beans", "Star Anise Whole"],
    "grocery/organic-health": ["Chia Seeds", "Spirulina Powder", "Moringa Capsules", "Ashwagandha Powder", "Hemp Seeds", "Turmeric Latte Mix"],
    "grocery/baby-care": ["Organic Baby Food", "Ragi Cerelac", "Baby Wipes Natural", "Diaper Eco Pack", "Baby Oil Cold Pressed"],
    "grocery/cleaning": ["Enzyme Cleaner", "Bamboo Paper Towels", "Dish Soap Refill", "Laundry Pods Eco", "Garbage Bags Compostable"],
}

INDIAN_CITIES = ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Chennai", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Lucknow"]
AREAS_BY_CITY = {
    "Mumbai": ["Andheri", "Bandra", "Powai", "Dadar", "Juhu", "Malad"],
    "Delhi": ["Connaught Place", "Dwarka", "Rohini", "Saket", "Vasant Kunj"],
    "Bangalore": ["Koramangala", "Indiranagar", "Whitefield", "HSR Layout", "JP Nagar"],
    "Hyderabad": ["Banjara Hills", "HITEC City", "Gachibowli", "Jubilee Hills", "Madhapur"],
    "Chennai": ["T Nagar", "Anna Nagar", "Velachery", "Adyar", "Mylapore"],
    "Pune": ["Koregaon Park", "Viman Nagar", "Hinjewadi", "Kothrud", "Baner"],
    "Kolkata": ["Salt Lake", "Park Street", "Howrah", "New Town", "Ballygunge"],
    "Ahmedabad": ["SG Highway", "Satellite", "Prahlad Nagar", "Navrangpura"],
    "Jaipur": ["Vaishali Nagar", "C-Scheme", "Malviya Nagar", "Mansarovar"],
    "Lucknow": ["Gomti Nagar", "Hazratganj", "Indira Nagar", "Aliganj"],
}

# DGP point values
DGP_POINTS = {
    "demand_submit": 40,
    "demand_upvote": 5,
    "demand_received_upvote": 8,
    "cluster_formed": 60,
    "cluster_won": 25,
    "order_fulfilled": 30,
    "review": 10,
    "preorder": 15,
    "group_buy_join": 20,
}


class PlatformState:
    """Holds all platform-specific state across simulation days."""

    def __init__(self, rng):
        self.rng = rng
        self.demand_requests = []
        self.upvotes = []
        self.dgp_wallets = {}  # userId → {totalDgp, lifetimeDgp, rewardsLog[]}
        self.demand_clusters = []
        self.supply_bids = []
        self.reviews = []
        self.group_buys = []
        self.commerce_pool = {"totalAmount": 0.0, "contributions": []}
        self.next_demand_id = 1
        self.next_cluster_id = 1
        self.next_bid_id = 1
        self.next_review_id = 1
        self.next_groupbuy_id = 1

    def _ensure_wallet(self, user_id, username=""):
        if user_id not in self.dgp_wallets:
            self.dgp_wallets[user_id] = {
                "userId": user_id,
                "username": username,
                "totalDgp": 0,
                "lifetimeDgp": 0,
                "quarter": "Q2-2026",
                "rewardsLog": [],
            }
        return self.dgp_wallets[user_id]

    def _award_dgp(self, user_id, username, action, category="", details="", timestamp=""):
        wallet = self._ensure_wallet(user_id, username)
        points = DGP_POINTS.get(action, 0)
        wallet["totalDgp"] += points
        wallet["lifetimeDgp"] += points
        wallet["rewardsLog"].append({
            "action": action,
            "dgpEarned": points,
            "categoryPath": category,
            "details": details,
            "createdAt": timestamp,
        })


def simulate_platform_day(day_num, date, users, sellers, products, rng,
                          transactions_today, platform: PlatformState):
    """Simulate all platform behaviors for one day."""

    active_users = [u for u in users if u.get("is_active", True)]
    active_sellers = [s for s in sellers if s.get("is_active", True)]

    # ═══════════════════════════════════════════
    # PHASE 1: Demand Requests
    # ═══════════════════════════════════════════
    # 5-15% of active users post a demand request per day
    n_requestors = max(1, int(len(active_users) * rng.uniform(0.05, 0.15)))
    requestors = rng.choice(active_users, size=min(n_requestors, len(active_users)), replace=False)

    for user in requestors:
        cat = rng.choice(DEMAND_CATEGORIES)
        titles = DEMAND_TITLES.get(cat, ["Custom Product"])
        title = rng.choice(titles)
        city = user.get("city", rng.choice(INDIAN_CITIES))
        area = rng.choice(AREAS_BY_CITY.get(city, ["Central"]))
        max_price = int(rng.uniform(50, 800))

        req = {
            "id": f"DR{platform.next_demand_id:06d}",
            "userId": user["user_id"],
            "username": user.get("name", f"User_{user['user_id']}"),
            "title": title,
            "description": f"Looking for {title} in {area}, {city}. Max budget ₹{max_price}.",
            "categoryPath": cat,
            "maxPrice": max_price,
            "city": city,
            "area": area,
            "upvotes": 0,
            "downvotes": 0,
            "voterIds": [],
            "status": "open",
            "createdAt": date.replace(hour=int(rng.uniform(7, 22)), minute=int(rng.uniform(0, 59))).isoformat(),
            "day": day_num,
        }
        platform.demand_requests.append(req)
        platform.next_demand_id += 1

        # Award DGP for submitting
        platform._award_dgp(user["user_id"], user.get("name", ""), "demand_submit",
                            cat, f"Requested {title}", req["createdAt"])

    # ═══════════════════════════════════════════
    # PHASE 2: Upvotes & Downvotes
    # ═══════════════════════════════════════════
    # 20-40% of active users vote on existing requests
    open_requests = [r for r in platform.demand_requests if r["status"] == "open"]
    if open_requests:
        n_voters = max(1, int(len(active_users) * rng.uniform(0.2, 0.4)))
        voters = rng.choice(active_users, size=min(n_voters, len(active_users)), replace=False)

        for user in voters:
            # Pick 1-5 requests to vote on (weighted by recency)
            n_votes = int(rng.uniform(1, min(6, len(open_requests) + 1)))
            # Prefer recent requests
            weights = np.array([1.0 / (day_num - r["day"] + 1) for r in open_requests])
            weights /= weights.sum()
            vote_indices = rng.choice(len(open_requests), size=min(n_votes, len(open_requests)),
                                      replace=False, p=weights)

            for idx in vote_indices:
                req = open_requests[idx]
                if user["user_id"] in req["voterIds"] or user["user_id"] == req["userId"]:
                    continue  # Already voted or own request

                # 85% upvote, 15% downvote
                is_upvote = rng.random() < 0.85
                ts = date.replace(hour=int(rng.uniform(8, 23)), minute=int(rng.uniform(0, 59))).isoformat()

                if is_upvote:
                    req["upvotes"] += 1
                    platform._award_dgp(user["user_id"], user.get("name", ""), "demand_upvote",
                                        req["categoryPath"], f"Upvoted: {req['title']}", ts)
                    # Reward the request owner
                    platform._award_dgp(req["userId"], req["username"], "demand_received_upvote",
                                        req["categoryPath"], f"Your request '{req['title']}' got upvoted", ts)
                else:
                    req["downvotes"] += 1

                req["voterIds"].append(user["user_id"])

                platform.upvotes.append({
                    "requestId": req["id"],
                    "userId": user["user_id"],
                    "vote": "up" if is_upvote else "down",
                    "createdAt": ts,
                    "day": day_num,
                })

    # ═══════════════════════════════════════════
    # PHASE 3: Demand Cluster Formation
    # ═══════════════════════════════════════════
    # Group requests by category+city when threshold is reached
    cluster_candidates = defaultdict(list)
    for req in platform.demand_requests:
        if req["status"] == "open" and req["upvotes"] >= 3:
            key = f"{req['categoryPath']}|{req['city']}"
            cluster_candidates[key].append(req)

    CLUSTER_THRESHOLD = 5  # Minimum signals to form a cluster

    for key, requests in cluster_candidates.items():
        if len(requests) < CLUSTER_THRESHOLD:
            continue

        # Check if cluster already exists for this key
        existing = [c for c in platform.demand_clusters if c["key"] == key and c["status"] in ("forming", "active", "broadcast")]
        if existing:
            # Add new signals to existing cluster
            for c in existing:
                new_sigs = [r for r in requests if r["id"] not in c.get("requestIds", [])]
                c["signals"] += len(new_sigs)
                c["requestIds"].extend([r["id"] for r in new_sigs])
            continue

        cat, city = key.split("|")
        areas = list(set(r["area"] for r in requests if r.get("area")))
        price_ceiling = int(np.median([r["maxPrice"] for r in requests]))
        is_flash = len(requests) >= CLUSTER_THRESHOLD * 2  # Flash cell if double threshold

        cluster = {
            "id": f"DC{platform.next_cluster_id:05d}",
            "key": key,
            "categoryPath": cat,
            "city": city,
            "area": areas[0] if areas else "",
            "signals": len(requests),
            "priceCeiling": price_ceiling,
            "status": "active",
            "isFlashCell": is_flash,
            "requestIds": [r["id"] for r in requests],
            "broadcastAt": date.replace(hour=12).isoformat(),
            "expiryAt": (date + timedelta(days=7)).isoformat(),
            "winnerSeller": None,
            "createdAt": date.replace(hour=10).isoformat(),
            "day": day_num,
        }
        platform.demand_clusters.append(cluster)
        platform.next_cluster_id += 1

        # Mark requests as clustered
        for req in requests:
            req["status"] = "clustered"

        # Award DGP to all contributing users
        for req in requests:
            platform._award_dgp(req["userId"], req["username"], "cluster_formed",
                                cat, f"Cluster formed for {cat.split('/')[-1]} in {city}",
                                cluster["createdAt"])

        # Transition to broadcast after formation
        cluster["status"] = "broadcast"

    # ═══════════════════════════════════════════
    # PHASE 4: Seller Bidding
    # ═══════════════════════════════════════════
    broadcast_clusters = [c for c in platform.demand_clusters if c["status"] == "broadcast"]

    for cluster in broadcast_clusters:
        # 2-5 sellers bid per cluster
        n_bidders = min(len(active_sellers), int(rng.uniform(2, 6)))
        bidders = rng.choice(active_sellers, size=n_bidders, replace=False)

        for seller in bidders:
            # Price between 70-95% of ceiling
            unit_price = round(cluster["priceCeiling"] * rng.uniform(0.70, 0.95))
            delivery_hours = int(rng.choice([6, 12, 24, 48], p=[0.15, 0.35, 0.35, 0.15]))
            deposit = round(unit_price * cluster["signals"] * 0.10)

            # Bid score: lower price + faster delivery = higher score
            price_score = 1.0 - (unit_price / cluster["priceCeiling"])
            speed_score = 1.0 - (delivery_hours / 48)
            reliability = seller.get("reliability_score", 0.8)
            bid_score = round((price_score * 0.4 + speed_score * 0.3 + reliability * 0.3) * 100)

            bid = {
                "id": f"BID{platform.next_bid_id:06d}",
                "clusterId": cluster["id"],
                "sellerId": seller["seller_id"],
                "sellerName": seller.get("store_name", f"Seller_{seller['seller_id']}"),
                "unitPrice": unit_price,
                "deliveryHours": delivery_hours,
                "depositAmount": deposit,
                "bidScore": bid_score,
                "status": "submitted",
                "createdAt": date.replace(hour=int(rng.uniform(10, 18))).isoformat(),
                "day": day_num,
            }
            platform.supply_bids.append(bid)
            platform.next_bid_id += 1

        # Resolve bids for clusters that are 2+ days old
        cluster_age = day_num - cluster["day"]
        if cluster_age >= 2:
            cluster_bids = [b for b in platform.supply_bids
                           if b["clusterId"] == cluster["id"] and b["status"] == "submitted"]
            if cluster_bids:
                # Winner = highest bid score
                winner = max(cluster_bids, key=lambda b: b["bidScore"])
                winner["status"] = "won"
                cluster["status"] = "won"
                cluster["winnerSeller"] = winner["sellerName"]

                # Mark others as lost
                for b in cluster_bids:
                    if b["id"] != winner["id"]:
                        b["status"] = "lost"

                # Award DGP to cluster contributors
                for req_id in cluster.get("requestIds", []):
                    req = next((r for r in platform.demand_requests if r["id"] == req_id), None)
                    if req:
                        platform._award_dgp(req["userId"], req["username"], "cluster_won",
                                            cluster["categoryPath"],
                                            f"Cluster won by {winner['sellerName']}",
                                            winner["createdAt"])

    # ═══════════════════════════════════════════
    # PHASE 5: Reviews & Ratings
    # ═══════════════════════════════════════════
    # 30-50% of today's buyers leave a review
    if transactions_today:
        n_reviewers = max(1, int(len(transactions_today) * rng.uniform(0.3, 0.5)))
        review_txns = rng.choice(transactions_today, size=min(n_reviewers, len(transactions_today)), replace=False)

        for txn in review_txns:
            # Rating: weighted toward 4-5 stars (positive bias)
            rating = int(rng.choice([1, 2, 3, 4, 5], p=[0.02, 0.05, 0.13, 0.35, 0.45]))
            comments = {
                5: ["Excellent quality!", "Very fresh, will order again", "Fast delivery, great product",
                    "Best in class, highly recommend", "Perfect condition, love it"],
                4: ["Good quality overall", "Nice product, slightly overpriced", "Fresh and tasty",
                    "Quick delivery, good packaging", "Would buy again"],
                3: ["Average quality", "Decent but expected better", "OK for the price",
                    "Packaging could be better", "Not bad, not great"],
                2: ["Below expectations", "Not very fresh", "Late delivery", "Quality issues"],
                1: ["Very poor quality", "Arrived damaged", "Would not recommend", "Terrible experience"],
            }

            review = {
                "id": f"RV{platform.next_review_id:06d}",
                "transactionId": txn["transaction_id"],
                "userId": txn["user_id"],
                "rating": rating,
                "comment": rng.choice(comments[rating]),
                "items": [i["name"] for i in txn["items"][:3]],
                "sellerId": txn["items"][0]["seller_id"] if txn["items"] else "",
                "createdAt": (date + timedelta(hours=int(rng.uniform(1, 48)))).isoformat(),
                "day": day_num,
            }
            platform.reviews.append(review)
            platform.next_review_id += 1

            # Award DGP for review
            user = next((u for u in users if u["user_id"] == txn["user_id"]), None)
            if user:
                platform._award_dgp(txn["user_id"], user.get("name", ""),
                                    "review", "", f"Reviewed: {review['items'][0]}",
                                    review["createdAt"])

    # ═══════════════════════════════════════════
    # PHASE 6: Group Buy Participation
    # ═══════════════════════════════════════════
    # 3-8% of users join or create group buys
    n_groupbuyers = max(1, int(len(active_users) * rng.uniform(0.03, 0.08)))
    gb_users = rng.choice(active_users, size=min(n_groupbuyers, len(active_users)), replace=False)

    # Create 1-3 new group buys per day
    n_new_gbs = int(rng.uniform(1, 4))
    for _ in range(n_new_gbs):
        creator = rng.choice(gb_users)
        cat = rng.choice(DEMAND_CATEGORIES)
        titles = DEMAND_TITLES.get(cat, ["Bulk Product"])
        title = rng.choice(titles)
        city = creator.get("city", rng.choice(INDIAN_CITIES))
        target_qty = int(rng.choice([10, 20, 50, 100], p=[0.3, 0.35, 0.25, 0.1]))
        unit_price = int(rng.uniform(30, 500))
        discount = int(rng.uniform(10, 30))

        gb = {
            "id": f"GB{platform.next_groupbuy_id:05d}",
            "creatorId": creator["user_id"],
            "creatorName": creator.get("name", f"User_{creator['user_id']}"),
            "title": f"Group Buy: {title}",
            "categoryPath": cat,
            "city": city,
            "targetQuantity": target_qty,
            "currentQuantity": 1,
            "unitPrice": unit_price,
            "discountPercent": discount,
            "participants": [creator["user_id"]],
            "status": "open",
            "expiresAt": (date + timedelta(days=int(rng.uniform(3, 14)))).isoformat(),
            "createdAt": date.replace(hour=int(rng.uniform(9, 20))).isoformat(),
            "day": day_num,
        }
        platform.group_buys.append(gb)
        platform.next_groupbuy_id += 1

        platform._award_dgp(creator["user_id"], creator.get("name", ""), "group_buy_join",
                            cat, f"Created group buy for {title}", gb["createdAt"])

    # Others join existing open group buys
    open_gbs = [g for g in platform.group_buys if g["status"] == "open"]
    for user in gb_users:
        if not open_gbs:
            break
        # Pick a group buy in same city
        user_city = user.get("city", "")
        city_gbs = [g for g in open_gbs if g["city"] == user_city and user["user_id"] not in g["participants"]]
        if not city_gbs:
            city_gbs = [g for g in open_gbs if user["user_id"] not in g["participants"]]
        if not city_gbs:
            continue

        gb = rng.choice(city_gbs)
        gb["participants"].append(user["user_id"])
        gb["currentQuantity"] += int(rng.uniform(1, 3))

        platform._award_dgp(user["user_id"], user.get("name", ""), "group_buy_join",
                            gb["categoryPath"], f"Joined: {gb['title']}",
                            date.replace(hour=int(rng.uniform(10, 22))).isoformat())

        # Complete group buy if target reached
        if gb["currentQuantity"] >= gb["targetQuantity"]:
            gb["status"] = "completed"

    # Expire old group buys
    for gb in platform.group_buys:
        if gb["status"] == "open" and gb.get("expiresAt", "") < date.isoformat():
            gb["status"] = "expired" if gb["currentQuantity"] < gb["targetQuantity"] else "completed"

    # ═══════════════════════════════════════════
    # PHASE 7: Commerce Pool Accumulation
    # ═══════════════════════════════════════════
    # 2% of each transaction goes into the commerce pool
    for txn in transactions_today:
        contribution = round(txn["total_amount"] * 0.02, 2)
        platform.commerce_pool["totalAmount"] += contribution
        platform.commerce_pool["contributions"].append({
            "transactionId": txn["transaction_id"],
            "amount": contribution,
            "date": date.isoformat(),
            "day": day_num,
        })

    # ═══════════════════════════════════════════
    # PHASE 8: Order Fulfillment DGP
    # ═══════════════════════════════════════════
    for txn in transactions_today:
        user = next((u for u in users if u["user_id"] == txn["user_id"]), None)
        if user:
            platform._award_dgp(txn["user_id"], user.get("name", ""), "order_fulfilled",
                                txn["items"][0]["category"] if txn["items"] else "",
                                f"Order {txn['transaction_id']} fulfilled",
                                txn["timestamp"])

    # ── Return daily platform stats ──
    return {
        "demand_requests_today": len(requestors),
        "upvotes_today": sum(1 for v in platform.upvotes if v["day"] == day_num),
        "downvotes_today": sum(1 for v in platform.upvotes if v["day"] == day_num and v["vote"] == "down"),
        "clusters_formed_today": sum(1 for c in platform.demand_clusters if c["day"] == day_num),
        "bids_today": sum(1 for b in platform.supply_bids if b["day"] == day_num),
        "reviews_today": sum(1 for r in platform.reviews if r["day"] == day_num),
        "group_buys_active": sum(1 for g in platform.group_buys if g["status"] == "open"),
        "commerce_pool_total": round(platform.commerce_pool["totalAmount"], 2),
        "total_dgp_awarded": sum(w["lifetimeDgp"] for w in platform.dgp_wallets.values()),
    }
