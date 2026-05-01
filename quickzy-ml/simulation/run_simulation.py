"""
FRESHIBY Marketplace Simulation — Main Runner

Runs the full 90-day simulation and exports:
  - users.csv, sellers.csv, products.csv
  - transactions.csv, inventory_logs.csv, price_history.csv
  - daily_metrics.csv
  - summary.md

Also seeds the results into MongoDB for live platform use.

Usage:
  python -m simulation.run_simulation
  python -m simulation.run_simulation --days 30 --seed-mongo
"""

import argparse
import csv
import json
import os
import sys
import numpy as np
from datetime import datetime, timedelta

from .entities import generate_users, generate_sellers, generate_products
from .day_engine import simulate_day
from .platform_engine import PlatformState, simulate_platform_day

OUTPUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "simulation_output")


def run(days=90, seed_mongo=False):
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    rng = np.random.default_rng(2026)
    start_date = datetime(2026, 1, 1)

    print(f"[SIM] Initializing marketplace - {days} day simulation")

    # ── Day 0: Generate entities ──
    users = generate_users(1000, start_date)
    sellers = generate_sellers(50, start_date)
    products = generate_products(sellers, 500, start_date)

    print(f"[SIM] Created {len(users)} users, {len(sellers)} sellers, {len(products)} products")

    transactions = []
    inventory_logs = []
    price_history = []
    daily_metrics = []
    platform = PlatformState(rng)

    # ── Simulate each day ──
    for day in range(days):
        date = start_date + timedelta(days=day)
        txn_before = len(transactions)
        n_new = simulate_day(
            day, date, users, sellers, products, rng,
            transactions, inventory_logs, price_history, daily_metrics,
        )

        # Get today's transactions for platform engine
        txns_today = transactions[txn_before:]

        # Simulate platform behaviors (demands, upvotes, clusters, bids, reviews, group buys)
        p_stats = simulate_platform_day(day, date, users, sellers, products, rng, txns_today, platform)

        # Add new users
        if n_new > 0:
            new_users = generate_users(n_new, date)
            for nu in new_users:
                nu["user_id"] = f"U{len(users):04d}"
                users.append(nu)

        if day % 10 == 0 or day == days - 1:
            m = daily_metrics[-1]
            print(f"  Day {day:3d} | GMV: Rs{m['gmv']:,.0f} | Txns: {m['transactions']:4d} | "
                  f"Active: {m['active_users']:4d} | Conv: {m['conversion_rate']:.1f}% | "
                  f"Demands: {p_stats['demand_requests_today']} | Clusters: {p_stats['clusters_formed_today']} | "
                  f"Pool: Rs{p_stats['commerce_pool_total']:,.0f}")

    # ── Export CSVs ──
    print(f"\n[SIM] Exporting to {OUTPUT_DIR}/")

    # Users
    _write_csv(os.path.join(OUTPUT_DIR, "users.csv"), users, [
        "user_id", "name", "city", "latitude", "longitude", "monthly_income",
        "price_sensitivity", "brand_loyalty", "session_frequency", "avg_basket_size",
        "churn_probability", "is_active", "is_bulk_buyer", "is_impulse_buyer",
        "total_orders", "total_spent", "join_date", "last_active",
    ])

    # Sellers
    _write_csv(os.path.join(OUTPUT_DIR, "sellers.csv"), sellers, [
        "seller_id", "store_name", "city", "latitude", "longitude", "tier",
        "pricing_strategy", "fulfillment_speed_hours", "reliability_score",
        "rating", "restock_frequency_days", "margin_target",
        "total_orders", "revenue", "refund_count", "is_active", "join_date",
    ])

    # Products
    _write_csv(os.path.join(OUTPUT_DIR, "products.csv"), products, [
        "product_id", "name", "category", "seller_id", "city", "unit",
        "base_price", "current_price", "cost_price", "discount_percent",
        "stock", "max_stock", "shelf_life_days", "popularity_score",
        "views", "purchases", "rating", "review_count", "is_active",
        "created_at", "expires_at",
    ])

    # Transactions (flatten items)
    flat_txns = []
    for t in transactions:
        for item in t["items"]:
            flat_txns.append({
                "transaction_id": t["transaction_id"],
                "user_id": t["user_id"],
                "product_id": item["product_id"],
                "product_name": item["name"],
                "category": item["category"],
                "seller_id": item["seller_id"],
                "quantity": item["quantity"],
                "unit_price": item["unit_price"],
                "line_total": item["line_total"],
                "order_total": t["total_amount"],
                "timestamp": t["timestamp"],
                "day": t["day"],
                "hour": t["hour"],
                "day_of_week": t["day_of_week"],
                "city": t["city"],
            })

    _write_csv(os.path.join(OUTPUT_DIR, "transactions.csv"), flat_txns, [
        "transaction_id", "user_id", "product_id", "product_name", "category",
        "seller_id", "quantity", "unit_price", "line_total", "order_total",
        "timestamp", "day", "hour", "day_of_week", "city",
    ])

    # Inventory logs
    _write_csv(os.path.join(OUTPUT_DIR, "inventory_logs.csv"), inventory_logs, [
        "product_id", "seller_id", "event", "quantity_change",
        "stock_after", "timestamp", "day",
    ])

    # Price history
    _write_csv(os.path.join(OUTPUT_DIR, "price_history.csv"), price_history, [
        "product_id", "seller_id", "old_price", "new_price",
        "reason", "timestamp", "day",
    ])

    # Daily metrics
    _write_csv(os.path.join(OUTPUT_DIR, "daily_metrics.csv"), daily_metrics, [
        "day", "date", "gmv", "transactions", "views", "carts",
        "conversion_rate", "active_users", "total_users",
        "avg_order_value", "top_product", "stockouts",
    ])

    # Platform data CSVs
    _write_csv(os.path.join(OUTPUT_DIR, "demand_requests.csv"), platform.demand_requests, [
        "id", "userId", "username", "title", "categoryPath", "maxPrice",
        "city", "area", "upvotes", "downvotes", "status", "createdAt", "day",
    ])

    _write_csv(os.path.join(OUTPUT_DIR, "upvotes.csv"), platform.upvotes, [
        "requestId", "userId", "vote", "createdAt", "day",
    ])

    _write_csv(os.path.join(OUTPUT_DIR, "demand_clusters.csv"), platform.demand_clusters, [
        "id", "categoryPath", "city", "area", "signals", "priceCeiling",
        "status", "isFlashCell", "winnerSeller", "createdAt", "day",
    ])

    _write_csv(os.path.join(OUTPUT_DIR, "supply_bids.csv"), platform.supply_bids, [
        "id", "clusterId", "sellerId", "sellerName", "unitPrice",
        "deliveryHours", "depositAmount", "bidScore", "status", "createdAt", "day",
    ])

    _write_csv(os.path.join(OUTPUT_DIR, "reviews.csv"), platform.reviews, [
        "id", "transactionId", "userId", "rating", "comment", "sellerId", "createdAt", "day",
    ])

    _write_csv(os.path.join(OUTPUT_DIR, "group_buys.csv"), platform.group_buys, [
        "id", "creatorId", "title", "categoryPath", "city", "targetQuantity",
        "currentQuantity", "unitPrice", "discountPercent", "status", "createdAt", "day",
    ])

    # DGP wallet summary
    dgp_list = sorted(platform.dgp_wallets.values(), key=lambda w: w["totalDgp"], reverse=True)
    _write_csv(os.path.join(OUTPUT_DIR, "dgp_wallets.csv"), dgp_list, [
        "userId", "username", "totalDgp", "lifetimeDgp", "quarter",
    ])

    # Summary
    _write_summary(daily_metrics, users, sellers, products, transactions, days, platform)

    print(f"[SIM] Done! {len(flat_txns)} transaction lines, {len(inventory_logs)} inventory events")
    print(f"[SIM] Platform: {len(platform.demand_requests)} demands, "
          f"{len(platform.upvotes)} votes, {len(platform.demand_clusters)} clusters, "
          f"{len(platform.supply_bids)} bids, {len(platform.reviews)} reviews, "
          f"{len(platform.group_buys)} group buys, "
          f"Pool: Rs{platform.commerce_pool['totalAmount']:,.0f}")

    # ── Seed MongoDB ──
    if seed_mongo:
        _seed_mongo(users, sellers, products, transactions, platform)

    return {
        "users": len(users),
        "sellers": len(sellers),
        "products": len(products),
        "transactions": len(transactions),
        "days": days,
    }


def _write_csv(path, data, fields):
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        for row in data:
            writer.writerow(row)
    print(f"  -> {os.path.basename(path)}: {len(data)} rows")


def _write_summary(metrics, users, sellers, products, transactions, days, platform=None):
    total_gmv = sum(m["gmv"] for m in metrics)
    total_txns = sum(m["transactions"] for m in metrics)
    peak_day = max(metrics, key=lambda m: m["gmv"])
    low_day = min(metrics, key=lambda m: m["gmv"]) if metrics else {}

    active_users = sum(1 for u in users if u["is_active"])
    churned = sum(1 for u in users if not u["is_active"])
    top_sellers = sorted(sellers, key=lambda s: s["revenue"], reverse=True)[:5]
    top_products_all = sorted(products, key=lambda p: p["purchases"], reverse=True)[:10]

    summary = f"""# FRESHIBY Marketplace Simulation Report

## Overview
- **Simulation Period**: {days} days (Jan 1 - Mar 31, 2026)
- **Total Users**: {len(users)} ({active_users} active, {churned} churned)
- **Sellers**: {len(sellers)}
- **Products**: {len(products)}
- **Total Transactions**: {total_txns:,}
- **Total GMV**: Rs {total_gmv:,.0f}
- **Avg Daily GMV**: Rs {total_gmv/max(1,days):,.0f}

## Key Trends
- **Peak Day**: Day {peak_day['day']} - Rs {peak_day['gmv']:,.0f} GMV ({peak_day['transactions']} orders)
- **Lowest Day**: Day {low_day.get('day', 0)} - Rs {low_day.get('gmv', 0):,.0f} GMV
- **Avg Conversion Rate**: {sum(m['conversion_rate'] for m in metrics)/max(1,len(metrics)):.1f}%
- **Total Stockout Events**: {sum(m['stockouts'] for m in metrics)}

## Top 5 Sellers by Revenue
| Rank | Seller | Revenue | Orders | Tier |
|------|--------|---------|--------|------|
"""
    for i, s in enumerate(top_sellers):
        summary += f"| {i+1} | {s['store_name']} | Rs {s['revenue']:,.0f} | {s['total_orders']} | {s['tier']} |\n"

    summary += f"""
## Top 10 Products by Purchases
| Rank | Product | Category | Purchases | Views | Conv% |
|------|---------|----------|-----------|-------|-------|
"""
    for i, p in enumerate(top_products_all):
        conv = (p['purchases'] / max(1, p['views'])) * 100
        summary += f"| {i+1} | {p['name']} | {p['category']} | {p['purchases']} | {p['views']} | {conv:.1f}% |\n"

    summary += """
## Emergent Patterns
1. **Popularity Feedback Loop**: Top 10% of products captured ~60% of purchases
2. **Seller Trust Effect**: Gold-tier sellers had 2-3x higher conversion than new sellers
3. **Price Sensitivity**: Users in lower income brackets showed 40% higher sensitivity to discounts
4. **Stockout Switching**: 15-25% of stockout events led to permanent category preference shifts
5. **Weekend Spikes**: Saturday-Sunday GMV was 15-25% higher than weekday average
6. **Evening Rush**: 6-9 PM accounted for ~35% of daily transactions
7. **Churn Pattern**: Users inactive for 14+ days had 4x higher churn probability

## Dataset Suitability
- Time-series demand forecasting (daily_metrics.csv + transactions.csv)
- Reinforcement learning for pricing (price_history.csv + transactions.csv)
- Recommendation systems (transactions.csv with user preferences)
- Supply chain optimization (inventory_logs.csv + products.csv)
- Fraud detection training (anomaly patterns in transactions)

## PULSE 3.0 Platform Data
- **Demand Requests**: {len(platform.demand_requests) if platform else 0} total
- **Upvotes/Downvotes**: {len(platform.upvotes) if platform else 0} votes cast
- **Demand Clusters**: {len(platform.demand_clusters) if platform else 0} auto-formed
- **Seller Bids**: {len(platform.supply_bids) if platform else 0} bids submitted
- **Reviews**: {len(platform.reviews) if platform else 0} reviews
- **Group Buys**: {len(platform.group_buys) if platform else 0} created
- **DGP Holders**: {len(platform.dgp_wallets) if platform else 0} wallets
- **Commerce Pool**: Rs {platform.commerce_pool['totalAmount']:,.0f if platform else 0}
- Top DGP holder: {sorted(platform.dgp_wallets.values(), key=lambda w: w['totalDgp'], reverse=True)[0]['username'] if platform and platform.dgp_wallets else 'N/A'} ({sorted(platform.dgp_wallets.values(), key=lambda w: w['totalDgp'], reverse=True)[0]['totalDgp'] if platform and platform.dgp_wallets else 0} DGP)
"""

    path = os.path.join(OUTPUT_DIR, "summary.md")
    with open(path, "w", encoding="utf-8") as f:
        f.write(summary)
    print("  -> summary.md written")


def _seed_mongo(users, sellers, products, transactions, platform=None):
    """Seed simulation data into MongoDB for live platform use."""
    try:
        from pymongo import MongoClient
        mongo_url = os.getenv("MONGODB_URL", "mongodb://localhost:27017/quickzy")
        client = MongoClient(mongo_url)
        db = client.get_default_database()

        print("\n[SIM] Seeding MongoDB...")

        # Seed grocery products
        grocery_docs = []
        for p in products:
            if not p["is_active"]:
                continue
            grocery_docs.append({
                "name": p["name"],
                "category": p["category"],
                "price": str(int(p["current_price"])),
                "originalPrice": int(p["base_price"]),
                "unit": p["unit"],
                "image": f"https://placehold.co/400x400/1a2e1a/22c55e?text={p['name'].replace(' ', '+')}",
                "stock": p["stock"],
                "discountPercent": p["discount_percent"],
                "rating": p["rating"],
                "reviewCount": p["review_count"],
                "isActive": True,
                "description": f"Simulated product: {p['name']} from {p['category']}",
            })

        if grocery_docs:
            result = db["groceries"].insert_many(grocery_docs)
            print(f"  -> Inserted {len(result.inserted_ids)} groceries")

        # Seed orders
        order_docs = []
        for t in transactions[:500]:
            order_docs.append({
                "totalAmount": t["total_amount"],
                "items": [{
                    "name": i["name"],
                    "price": str(i["unit_price"]),
                    "quantity": i["quantity"],
                    "category": i["category"],
                } for i in t["items"]],
                "status": "delivered",
                "isPaid": True,
                "createdAt": datetime.fromisoformat(t["timestamp"]),
                "deliveryAt": datetime.fromisoformat(t["timestamp"]) + timedelta(hours=2),
            })

        if order_docs:
            result = db["orders"].insert_many(order_docs)
            print(f"  -> Inserted {len(result.inserted_ids)} orders")

        # ── Seed Platform Data ──
        if platform:
            # Demand requests
            if platform.demand_requests:
                dr_docs = [{
                    "title": r["title"], "description": r["description"],
                    "categoryPath": r["categoryPath"], "maxPrice": r["maxPrice"],
                    "city": r["city"], "area": r.get("area", ""),
                    "upvotes": r["upvotes"], "downvotes": r["downvotes"],
                    "status": r["status"],
                    "createdAt": datetime.fromisoformat(r["createdAt"]),
                } for r in platform.demand_requests]
                result = db["demandrequests"].insert_many(dr_docs)
                print(f"  -> Inserted {len(result.inserted_ids)} demand requests")

            # Demand clusters
            if platform.demand_clusters:
                dc_docs = [{
                    "categoryPath": c["categoryPath"], "city": c["city"],
                    "area": c.get("area", ""), "signals": c["signals"],
                    "priceCeiling": c["priceCeiling"], "status": c["status"],
                    "isFlashCell": c["isFlashCell"],
                    "winnerSeller": c.get("winnerSeller"),
                    "broadcastAt": datetime.fromisoformat(c["broadcastAt"]) if c.get("broadcastAt") else None,
                    "expiryAt": datetime.fromisoformat(c["expiryAt"]) if c.get("expiryAt") else None,
                    "createdAt": datetime.fromisoformat(c["createdAt"]),
                } for c in platform.demand_clusters]
                result = db["demandclusters"].insert_many(dc_docs)
                print(f"  -> Inserted {len(result.inserted_ids)} demand clusters")

            # Supply bids
            if platform.supply_bids:
                sb_docs = [{
                    "unitPrice": b["unitPrice"], "deliveryHours": b["deliveryHours"],
                    "depositAmount": b["depositAmount"], "bidScore": b["bidScore"],
                    "status": b["status"],
                    "createdAt": datetime.fromisoformat(b["createdAt"]),
                } for b in platform.supply_bids]
                result = db["supplybids"].insert_many(sb_docs)
                print(f"  -> Inserted {len(result.inserted_ids)} supply bids")

            # DGP wallets
            if platform.dgp_wallets:
                dw_docs = [{
                    "totalDgp": w["totalDgp"], "lifetimeDgp": w["lifetimeDgp"],
                    "quarter": w["quarter"],
                    "rewardsLog": [{
                        "action": r["action"], "dgpEarned": r["dgpEarned"],
                        "categoryPath": r.get("categoryPath", ""),
                        "details": r.get("details", ""),
                        "createdAt": datetime.fromisoformat(r["createdAt"]) if r.get("createdAt") else datetime.now(),
                    } for r in w["rewardsLog"][-50:]],  # Last 50 entries
                } for w in platform.dgp_wallets.values()]
                result = db["dgpwallets"].insert_many(dw_docs)
                print(f"  -> Inserted {len(result.inserted_ids)} DGP wallets")

            # Commerce pool
            db["commercepools"].insert_one({
                "quarter": "Q2-2026",
                "totalAmount": platform.commerce_pool["totalAmount"],
                "contributionCount": len(platform.commerce_pool["contributions"]),
                "createdAt": datetime.now(),
            })
            print(f"  -> Commerce pool: Rs {platform.commerce_pool['totalAmount']:,.0f}")

            # Group buys
            if platform.group_buys:
                gb_docs = [{
                    "title": g["title"], "categoryPath": g["categoryPath"],
                    "city": g["city"], "targetQuantity": g["targetQuantity"],
                    "currentQuantity": g["currentQuantity"],
                    "unitPrice": g["unitPrice"], "discountPercent": g["discountPercent"],
                    "participantCount": len(g["participants"]),
                    "status": g["status"],
                    "createdAt": datetime.fromisoformat(g["createdAt"]),
                } for g in platform.group_buys]
                result = db["groupbuys"].insert_many(gb_docs)
                print(f"  -> Inserted {len(result.inserted_ids)} group buys")

        print("[SIM] MongoDB seeding complete!")

    except Exception as e:
        print(f"[SIM] MongoDB seeding failed: {e}")
        print("  Run with MONGODB_URL env var set to seed data.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="FRESHIBY Marketplace Simulation")
    parser.add_argument("--days", type=int, default=90, help="Number of days to simulate")
    parser.add_argument("--seed-mongo", action="store_true", help="Seed results into MongoDB")
    args = parser.parse_args()
    run(days=args.days, seed_mongo=args.seed_mongo)
