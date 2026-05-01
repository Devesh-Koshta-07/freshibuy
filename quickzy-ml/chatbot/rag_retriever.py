"""
FRESHIBY RAG (Retrieval-Augmented Generation) Module
Retrieves relevant context from MongoDB collections before LLM inference.

Architecture:
  User Query → Intent Classifier → Retrieve Context → Augment Prompt → LLM → Response

Context Sources:
  - Products (name, category, price, stock, description)
  - Demand Requests (trending demands, upvotes, community signals)
  - Orders (user's purchase history, delivery status)
  - Demand Clusters (PULSE active clusters, bids)
  - Store Profiles (seller info, ratings)
"""

import re
from typing import Optional
from bson import ObjectId


# ── Intent Classification ────────────────────────────────────────────

INTENT_PATTERNS = {
    "order_status": [
        r"(?:my|the)\s+(?:order|orders|delivery|deliveries)",
        r"(?:track|where|status)\s+(?:my|the|of)?\s*(?:order|package|delivery)",
        r"(?:when|how long|eta)\s+(?:will|does)\s+(?:my|the)\s+(?:order|delivery)",
        r"order\s+(?:status|tracking|update)",
        r"(?:where.s|wheres)\s+my\s+(?:order|delivery|package)",
    ],
    "price_check": [
        r"(?:price|cost|how much|cheapest|budget)\s+(?:of|for|is)\s+(.+)",
        r"(?:compare|comparison)\s+(?:price|prices)",
    ],
    "demand_trends": [
        r"(?:trending|popular|most requested|hot|demand|what.s hot)",
        r"(?:what are|show me)\s+(?:trending|popular|top)\s+(?:items|products|demands|requests)",
        r"(?:community|pulse|cluster|signals)",
    ],
    "recommendation": [
        r"(?:suggest|recommend|what should|similar|like this|alternatives)",
        r"(?:meal|recipe|combo|bundle|pair with)",
        r"(?:healthy|organic|diet|keto|vegan)\s+(?:options|alternatives|products)",
    ],
    "product_search": [
        r"(?:find|search|look for|show|get|which)\s+(?:me\s+)?(?:some\s+)?(.+?)(?:\s+product|\s+item|\?|$)",
        r"(?:do you|does|have|any)\s+(.+?)(?:\s+available|\s+in stock|\?|$)",
    ],
}


def classify_intent(query: str) -> tuple[str, Optional[str]]:
    """Classify user query intent and extract the subject entity."""
    q = query.lower().strip()

    for intent, patterns in INTENT_PATTERNS.items():
        for pattern in patterns:
            match = re.search(pattern, q, re.IGNORECASE)
            if match:
                entity = match.group(1).strip() if match.lastindex else None
                return intent, entity

    return "general", None


# ── Context Retrieval ─────────────────────────────────────────────────

async def retrieve_product_context(db, query: str, entity: str = None, limit: int = 5) -> list[dict]:
    """Search products by text similarity (regex match on name/category)."""
    search_term = entity or query
    # Build a regex that matches any word in the search term
    words = [w for w in search_term.split() if len(w) > 2]
    if not words:
        return []

    regex_pattern = "|".join(re.escape(w) for w in words)

    products = list(
        db.products.find(
            {
                "$or": [
                    {"name": {"$regex": regex_pattern, "$options": "i"}},
                    {"category": {"$regex": regex_pattern, "$options": "i"}},
                    {"description": {"$regex": regex_pattern, "$options": "i"}},
                ]
            },
            {
                "name": 1, "category": 1, "price": 1, "stock": 1,
                "description": 1, "unit": 1, "images": {"$slice": 1},
            },
        )
        .sort("stock", -1)
        .limit(limit)
    )

    return [
        {
            "id": str(p["_id"]),
            "name": p.get("name", ""),
            "category": p.get("category", ""),
            "price": p.get("price", 0),
            "stock": p.get("stock", 0),
            "unit": p.get("unit", ""),
            "description": (p.get("description", "") or "")[:100],
        }
        for p in products
    ]


async def retrieve_order_context(db, user_id: str, limit: int = 5) -> list[dict]:
    """Fetch recent orders for a user."""
    try:
        oid = ObjectId(user_id)
    except Exception:
        return []

    orders = list(
        db.orders.find(
            {"user": oid},
            {
                "status": 1, "totalAmount": 1, "createdAt": 1,
                "items": {"$slice": 3}, "deliveryAddress": 1,
            },
        )
        .sort("createdAt", -1)
        .limit(limit)
    )

    return [
        {
            "id": str(o["_id"]),
            "status": o.get("status", "unknown"),
            "amount": o.get("totalAmount", 0),
            "items_count": len(o.get("items", [])),
            "created": str(o.get("createdAt", "")),
        }
        for o in orders
    ]


async def retrieve_demand_context(db, entity: str = None, limit: int = 5) -> list[dict]:
    """Fetch trending demand requests."""
    filter_q = {"status": "open"}
    if entity:
        words = [w for w in entity.split() if len(w) > 2]
        if words:
            regex = "|".join(re.escape(w) for w in words)
            filter_q["$or"] = [
                {"productName": {"$regex": regex, "$options": "i"}},
                {"category": {"$regex": regex, "$options": "i"}},
            ]

    demands = list(
        db.demandrequests.find(
            filter_q,
            {
                "productName": 1, "category": 1, "upvoteCount": 1,
                "city": 1, "area": 1, "status": 1,
            },
        )
        .sort("upvoteCount", -1)
        .limit(limit)
    )

    return [
        {
            "name": d.get("productName", ""),
            "category": d.get("category", ""),
            "upvotes": d.get("upvoteCount", 0),
            "city": d.get("city", ""),
            "area": d.get("area", ""),
        }
        for d in demands
    ]


async def retrieve_cluster_context(db, limit: int = 5) -> list[dict]:
    """Fetch active PULSE demand clusters."""
    clusters = list(
        db.demandclusters.find(
            {"status": {"$in": ["active", "broadcast"]}},
            {
                "categoryPath": 1, "city": 1, "area": 1,
                "signalCount": 1, "priceCeiling": 1, "isFlashCell": 1,
            },
        )
        .sort("signalCount", -1)
        .limit(limit)
    )

    return [
        {
            "category": c.get("categoryPath", "").replace("grocery/", ""),
            "city": c.get("city", ""),
            "signals": c.get("signalCount", 0),
            "price_ceiling": c.get("priceCeiling", 0),
            "is_flash": c.get("isFlashCell", False),
        }
        for c in clusters
    ]


# ── Context Formatter ─────────────────────────────────────────────────

def format_context(
    intent: str,
    products: list = None,
    orders: list = None,
    demands: list = None,
    clusters: list = None,
) -> str:
    """Format retrieved context into a structured prompt section."""
    sections = []

    if products:
        items = "\n".join(
            f"  - {p['name']} (₹{p['price']}, stock: {p['stock']}, category: {p['category']})"
            for p in products
        )
        sections.append(f"**Available Products:**\n{items}")

    if orders:
        items = "\n".join(
            f"  - Order #{o['id'][-6:]}: {o['status']}, ₹{o['amount']}, {o['items_count']} items, placed {o['created']}"
            for o in orders
        )
        sections.append(f"**Recent Orders:**\n{items}")

    if demands:
        items = "\n".join(
            f"  - {d['name']} ({d['category']}) — {d['upvotes']} upvotes in {d.get('city', 'unknown')}"
            for d in demands
        )
        sections.append(f"**Trending Demands:**\n{items}")

    if clusters:
        items = "\n".join(
            f"  - {c['category']} in {c['city']} — {c['signals']} signals, ceiling ₹{c['price_ceiling']}"
            + (" ⚡ FLASH" if c['is_flash'] else "")
            for c in clusters
        )
        sections.append(f"**Active PULSE Clusters:**\n{items}")

    if not sections:
        return "No relevant context found in the database."

    return "\n\n".join(sections)


# ── Main RAG Pipeline ─────────────────────────────────────────────────

async def rag_retrieve(
    query: str,
    user_id: str,
    db,
) -> dict:
    """
    Full RAG pipeline:
    1. Classify intent
    2. Retrieve relevant context from MongoDB
    3. Return formatted context + intent metadata
    """
    intent, entity = classify_intent(query)

    products = []
    orders = []
    demands = []
    clusters = []

    # Retrieve based on intent
    if intent in ("product_search", "price_check", "recommendation"):
        products = await retrieve_product_context(db, query, entity)

    if intent == "order_status":
        orders = await retrieve_order_context(db, user_id)

    if intent in ("demand_trends", "general"):
        demands = await retrieve_demand_context(db, entity)
        clusters = await retrieve_cluster_context(db)

    # For general queries, also fetch some products
    if intent == "general" and not products:
        products = await retrieve_product_context(db, query, entity, limit=3)

    # For recommendations, also add demand context
    if intent == "recommendation":
        demands = await retrieve_demand_context(db, entity, limit=3)

    context_text = format_context(
        intent,
        products=products,
        orders=orders,
        demands=demands,
        clusters=clusters,
    )

    return {
        "intent": intent,
        "entity": entity,
        "context": context_text,
        "sources": {
            "products": len(products),
            "orders": len(orders),
            "demands": len(demands),
            "clusters": len(clusters),
        },
    }
