"""
B2B Demand Intelligence API — Exposes anonymized, aggregated demand
signals for brand partners and B2B integration.

Endpoints:
  GET /b2b/demand-signals   — Top trending demand signals by city/category
  GET /b2b/category-heatmap — Category demand heatmap across cities
  GET /b2b/product-velocity — Product velocity scores (demand growth rate)
"""

from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from datetime import datetime, timedelta
from api.db import get_db

router = APIRouter(prefix="/b2b", tags=["B2B Demand Intelligence"])


@router.get("/demand-signals")
async def demand_signals(
    city: Optional[str] = Query(None, description="Filter by city"),
    category: Optional[str] = Query(None, description="Filter by category"),
    days: int = Query(30, ge=1, le=90, description="Look-back window in days"),
    limit: int = Query(20, ge=1, le=100, description="Number of results"),
):
    """
    Top trending demand signals — anonymized aggregate of what customers
    are requesting most. Used by brand partners to identify supply gaps.
    """
    db = get_db()
    since = datetime.utcnow() - timedelta(days=days)

    match_stage: dict = {"createdAt": {"$gte": since}}
    if city:
        match_stage["city"] = city
    if category:
        match_stage["category"] = category

    pipeline = [
        {"$match": match_stage},
        {
            "$group": {
                "_id": {
                    "productName": {"$toLower": "$productName"},
                    "category": "$category",
                    "city": "$city",
                },
                "totalDemand": {"$sum": 1},
                "totalUpvotes": {"$sum": {"$ifNull": ["$upvoteCount", 0]}},
                "avgUpvotes": {"$avg": {"$ifNull": ["$upvoteCount", 0]}},
                "latestRequest": {"$max": "$createdAt"},
                "uniqueRequestors": {"$addToSet": "$user"},
            }
        },
        {
            "$project": {
                "_id": 0,
                "productName": "$_id.productName",
                "category": "$_id.category",
                "city": "$_id.city",
                "totalDemandRequests": "$totalDemand",
                "totalUpvotes": 1,
                "avgUpvotes": {"$round": ["$avgUpvotes", 1]},
                "uniqueRequestors": {"$size": "$uniqueRequestors"},
                "latestRequest": 1,
                "demandScore": {
                    "$add": [
                        {"$multiply": ["$totalDemand", 2]},
                        "$totalUpvotes",
                    ]
                },
            }
        },
        {"$sort": {"demandScore": -1}},
        {"$limit": limit},
    ]

    try:
        results = list(db["demandrequests"].aggregate(pipeline))
        # Serialize dates
        for r in results:
            if "latestRequest" in r and r["latestRequest"]:
                r["latestRequest"] = r["latestRequest"].isoformat()
        return {
            "signals": results,
            "meta": {
                "lookbackDays": days,
                "city": city,
                "category": category,
                "generatedAt": datetime.utcnow().isoformat(),
            },
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Aggregation error: {e}")


@router.get("/category-heatmap")
async def category_heatmap(
    days: int = Query(30, ge=1, le=90),
):
    """
    Category × City demand heatmap — shows which categories are
    hottest in which cities. Useful for regional supply planning.
    """
    db = get_db()
    since = datetime.utcnow() - timedelta(days=days)

    pipeline = [
        {"$match": {"createdAt": {"$gte": since}}},
        {
            "$group": {
                "_id": {"category": "$category", "city": "$city"},
                "demand": {"$sum": 1},
                "upvotes": {"$sum": {"$ifNull": ["$upvoteCount", 0]}},
            }
        },
        {
            "$project": {
                "_id": 0,
                "category": "$_id.category",
                "city": "$_id.city",
                "demandCount": "$demand",
                "upvoteCount": "$upvotes",
                "heatScore": {"$add": ["$demand", "$upvotes"]},
            }
        },
        {"$sort": {"heatScore": -1}},
    ]

    try:
        results = list(db["demandrequests"].aggregate(pipeline))
        return {
            "heatmap": results,
            "meta": {
                "lookbackDays": days,
                "generatedAt": datetime.utcnow().isoformat(),
            },
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Heatmap error: {e}")


@router.get("/product-velocity")
async def product_velocity(
    city: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    limit: int = Query(20, ge=1, le=100),
):
    """
    Product velocity — compares demand from the last 7 days vs the prior 7 days
    to compute a growth rate. High-velocity products are candidates for Group Buy
    or store inventory stocking.
    """
    db = get_db()
    now = datetime.utcnow()
    recent_start = now - timedelta(days=7)
    prior_start = now - timedelta(days=14)

    base_match: dict = {}
    if city:
        base_match["city"] = city
    if category:
        base_match["category"] = category

    async def count_period(start: datetime, end: datetime) -> list:
        match = {**base_match, "createdAt": {"$gte": start, "$lt": end}}
        pipeline = [
            {"$match": match},
            {
                "$group": {
                    "_id": {"$toLower": "$productName"},
                    "count": {"$sum": 1},
                    "category": {"$first": "$category"},
                    "city": {"$first": "$city"},
                }
            },
        ]
        return list(db["demandrequests"].aggregate(pipeline))

    try:
        recent_data = await count_period(recent_start, now)
        prior_data = await count_period(prior_start, recent_start)

        prior_map = {item["_id"]: item["count"] for item in prior_data}

        velocity = []
        for item in recent_data:
            name = item["_id"]
            recent_count = item["count"]
            prior_count = prior_map.get(name, 0)

            if prior_count > 0:
                growth_rate = round(((recent_count - prior_count) / prior_count) * 100, 1)
            elif recent_count > 0:
                growth_rate = 100.0  # New demand
            else:
                growth_rate = 0.0

            velocity.append({
                "productName": name,
                "category": item.get("category", ""),
                "city": item.get("city", ""),
                "recentDemand": recent_count,
                "priorDemand": prior_count,
                "growthRate": growth_rate,
                "velocityScore": round(recent_count * (1 + growth_rate / 100), 1),
            })

        velocity.sort(key=lambda x: x["velocityScore"], reverse=True)

        return {
            "products": velocity[:limit],
            "meta": {
                "recentPeriod": f"{recent_start.date()} to {now.date()}",
                "priorPeriod": f"{prior_start.date()} to {recent_start.date()}",
                "generatedAt": now.isoformat(),
            },
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Velocity error: {e}")
