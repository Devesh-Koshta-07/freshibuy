"""
FRESHIBY MCP (Model Context Protocol) Server
Exposes platform capabilities as tools that AI agents can invoke.

Tools:
  - search_products    → Search product catalog
  - check_order        → Check order status
  - get_trending       → Get trending demands
  - check_price        → Check dynamic pricing
  - get_recommendations → Get personalized recommendations
  - get_pulse_clusters → Get active demand clusters
  - submit_demand      → Submit a demand request
  - check_stock        → Check product stock levels

Run with: python -m chatbot.mcp_server
"""

import os
import json
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from dotenv import load_dotenv

load_dotenv()

from api.db import get_db


# ── Tool Definitions (MCP Schema) ────────────────────────────────────

TOOLS = [
    {
        "name": "search_products",
        "description": "Search the FRESHIBY product catalog by name, category, or description. Returns matching products with price, stock, and availability.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Search term (product name, category, or keyword)"},
                "category": {"type": "string", "description": "Optional category filter (e.g., 'Fruits & Vegetables', 'Dairy & Eggs')"},
                "max_results": {"type": "integer", "description": "Maximum results to return (default 10)", "default": 10},
            },
            "required": ["query"],
        },
    },
    {
        "name": "check_order",
        "description": "Check the status and details of a specific order by order ID, or list recent orders for a user.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "order_id": {"type": "string", "description": "Specific order ID to check"},
                "user_id": {"type": "string", "description": "User ID to list recent orders"},
                "limit": {"type": "integer", "description": "Number of recent orders (default 5)", "default": 5},
            },
        },
    },
    {
        "name": "get_trending",
        "description": "Get the most trending/popular demand requests from the community. Shows what products people are requesting most.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "category": {"type": "string", "description": "Optional category filter"},
                "city": {"type": "string", "description": "Optional city filter"},
                "limit": {"type": "integer", "description": "Number of results (default 10)", "default": 10},
            },
        },
    },
    {
        "name": "check_price",
        "description": "Check the current price of a product, including any dynamic pricing adjustments based on demand and stock.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "product_id": {"type": "string", "description": "Product ID to check price for"},
                "product_name": {"type": "string", "description": "Product name to search and check price"},
            },
        },
    },
    {
        "name": "get_pulse_clusters",
        "description": "Get active PULSE demand clusters — shows where community demand is forming and what sellers are bidding on.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "status": {"type": "string", "description": "Cluster status filter: active, broadcast, won (default: active,broadcast)", "default": "active,broadcast"},
                "city": {"type": "string", "description": "Optional city filter"},
                "limit": {"type": "integer", "description": "Number of results (default 10)", "default": 10},
            },
        },
    },
    {
        "name": "check_stock",
        "description": "Check stock availability for specific products or categories. Returns current stock levels and restock predictions.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "product_name": {"type": "string", "description": "Product name to check"},
                "category": {"type": "string", "description": "Category to check stock for"},
                "low_stock_only": {"type": "boolean", "description": "Only return low-stock items", "default": False},
            },
        },
    },
]


# ── Tool Implementations ─────────────────────────────────────────────

import re
from bson import ObjectId


def _safe_oid(id_str: str):
    """Try to convert string to ObjectId, return None if invalid."""
    try:
        return ObjectId(id_str)
    except Exception:
        return None


def search_products(query: str, category: str = "", max_results: int = 10) -> dict:
    """Search products in the catalog."""
    db = get_db()
    words = [w for w in query.split() if len(w) > 1]
    if not words:
        return {"products": [], "total": 0}

    regex = "|".join(re.escape(w) for w in words)
    filter_q: dict = {
        "$or": [
            {"name": {"$regex": regex, "$options": "i"}},
            {"category": {"$regex": regex, "$options": "i"}},
            {"description": {"$regex": regex, "$options": "i"}},
        ]
    }
    if category:
        filter_q["category"] = {"$regex": re.escape(category), "$options": "i"}

    products = list(
        db.products.find(filter_q, {
            "name": 1, "category": 1, "price": 1, "stock": 1,
            "unit": 1, "description": 1, "sellerName": 1,
        })
        .sort("stock", -1)
        .limit(max_results)
    )

    return {
        "products": [
            {
                "id": str(p["_id"]),
                "name": p.get("name", ""),
                "category": p.get("category", ""),
                "price": p.get("price", 0),
                "stock": p.get("stock", 0),
                "unit": p.get("unit", ""),
                "seller": p.get("sellerName", ""),
                "in_stock": (p.get("stock", 0) or 0) > 0,
            }
            for p in products
        ],
        "total": len(products),
        "query": query,
    }


def check_order(order_id: str = "", user_id: str = "", limit: int = 5) -> dict:
    """Check order status or list recent orders."""
    db = get_db()

    if order_id:
        oid = _safe_oid(order_id)
        if not oid:
            return {"error": "Invalid order ID format"}
        order = db.orders.find_one({"_id": oid}, {
            "status": 1, "totalAmount": 1, "createdAt": 1,
            "items": 1, "deliveryAddress": 1, "paymentMethod": 1,
        })
        if not order:
            return {"error": "Order not found"}
        return {
            "order": {
                "id": str(order["_id"]),
                "status": order.get("status", "unknown"),
                "amount": order.get("totalAmount", 0),
                "items": len(order.get("items", [])),
                "created": str(order.get("createdAt", "")),
                "payment": order.get("paymentMethod", ""),
            }
        }

    if user_id:
        uid = _safe_oid(user_id)
        if not uid:
            return {"error": "Invalid user ID"}
        orders = list(
            db.orders.find({"user": uid}, {
                "status": 1, "totalAmount": 1, "createdAt": 1,
                "items": {"$slice": 2},
            })
            .sort("createdAt", -1)
            .limit(limit)
        )
        return {
            "orders": [
                {
                    "id": str(o["_id"]),
                    "status": o.get("status", "unknown"),
                    "amount": o.get("totalAmount", 0),
                    "items_count": len(o.get("items", [])),
                    "created": str(o.get("createdAt", "")),
                }
                for o in orders
            ],
            "total": len(orders),
        }

    return {"error": "Provide order_id or user_id"}


def get_trending(category: str = "", city: str = "", limit: int = 10) -> dict:
    """Get trending demand requests."""
    db = get_db()
    filter_q: dict = {"status": "open"}
    if category:
        filter_q["category"] = {"$regex": re.escape(category), "$options": "i"}
    if city:
        filter_q["city"] = {"$regex": re.escape(city), "$options": "i"}

    demands = list(
        db.demandrequests.find(filter_q, {
            "productName": 1, "category": 1, "upvoteCount": 1,
            "city": 1, "area": 1, "preorderCount": 1,
        })
        .sort("upvoteCount", -1)
        .limit(limit)
    )

    return {
        "trending": [
            {
                "name": d.get("productName", ""),
                "category": d.get("category", ""),
                "upvotes": d.get("upvoteCount", 0),
                "preorders": d.get("preorderCount", 0),
                "city": d.get("city", ""),
                "area": d.get("area", ""),
            }
            for d in demands
        ],
        "total": len(demands),
    }


def check_price(product_id: str = "", product_name: str = "") -> dict:
    """Check product price."""
    db = get_db()
    product = None

    if product_id:
        oid = _safe_oid(product_id)
        if oid:
            product = db.products.find_one({"_id": oid}, {"name": 1, "price": 1, "stock": 1, "category": 1})

    if not product and product_name:
        product = db.products.find_one(
            {"name": {"$regex": re.escape(product_name), "$options": "i"}},
            {"name": 1, "price": 1, "stock": 1, "category": 1},
        )

    if not product:
        return {"error": "Product not found"}

    return {
        "product": {
            "id": str(product["_id"]),
            "name": product.get("name", ""),
            "price": product.get("price", 0),
            "stock": product.get("stock", 0),
            "category": product.get("category", ""),
        }
    }


def get_pulse_clusters(status: str = "active,broadcast", city: str = "", limit: int = 10) -> dict:
    """Get active PULSE demand clusters."""
    db = get_db()
    statuses = [s.strip() for s in status.split(",")]
    filter_q: dict = {"status": {"$in": statuses}}
    if city:
        filter_q["city"] = {"$regex": re.escape(city), "$options": "i"}

    clusters = list(
        db.demandclusters.find(filter_q, {
            "categoryPath": 1, "city": 1, "area": 1,
            "signalCount": 1, "priceCeiling": 1, "isFlashCell": 1, "status": 1,
        })
        .sort("signalCount", -1)
        .limit(limit)
    )

    return {
        "clusters": [
            {
                "id": str(c["_id"]),
                "category": c.get("categoryPath", "").replace("grocery/", ""),
                "city": c.get("city", ""),
                "area": c.get("area", ""),
                "signals": c.get("signalCount", 0),
                "price_ceiling": c.get("priceCeiling", 0),
                "is_flash_cell": c.get("isFlashCell", False),
                "status": c.get("status", ""),
            }
            for c in clusters
        ],
        "total": len(clusters),
    }


def check_stock(product_name: str = "", category: str = "", low_stock_only: bool = False) -> dict:
    """Check stock levels."""
    db = get_db()
    filter_q: dict = {}

    if product_name:
        filter_q["name"] = {"$regex": re.escape(product_name), "$options": "i"}
    if category:
        filter_q["category"] = {"$regex": re.escape(category), "$options": "i"}
    if low_stock_only:
        filter_q["stock"] = {"$lte": 5}

    products = list(
        db.products.find(filter_q, {"name": 1, "stock": 1, "category": 1, "price": 1})
        .sort("stock", 1)
        .limit(20)
    )

    return {
        "items": [
            {
                "name": p.get("name", ""),
                "stock": p.get("stock", 0),
                "category": p.get("category", ""),
                "price": p.get("price", 0),
                "status": "out_of_stock" if (p.get("stock", 0) or 0) <= 0
                         else "low_stock" if (p.get("stock", 0) or 0) <= 5
                         else "in_stock",
            }
            for p in products
        ],
        "total": len(products),
    }


# ── Tool Router ───────────────────────────────────────────────────────

TOOL_MAP = {
    "search_products": search_products,
    "check_order": check_order,
    "get_trending": get_trending,
    "check_price": check_price,
    "get_pulse_clusters": get_pulse_clusters,
    "check_stock": check_stock,
}


def call_tool(name: str, arguments: dict) -> dict:
    """Execute an MCP tool by name with given arguments."""
    handler = TOOL_MAP.get(name)
    if not handler:
        return {"error": f"Unknown tool: {name}"}
    try:
        return handler(**arguments)
    except Exception as e:
        return {"error": f"Tool execution failed: {str(e)}"}


def list_tools() -> list[dict]:
    """Return all available MCP tool definitions."""
    return TOOLS


# ── FastAPI MCP Endpoints ─────────────────────────────────────────────

def register_mcp_routes(app):
    """Register MCP endpoints on the FastAPI app."""
    from pydantic import BaseModel

    class ToolCallRequest(BaseModel):
        name: str
        arguments: dict = {}

    @app.get("/mcp/tools")
    async def mcp_list_tools():
        """List all available MCP tools and their schemas."""
        return {"tools": list_tools()}

    @app.post("/mcp/call")
    async def mcp_call_tool(req: ToolCallRequest):
        """Execute an MCP tool call."""
        result = call_tool(req.name, req.arguments)
        return {"tool": req.name, "result": result}

    @app.get("/mcp/health")
    async def mcp_health():
        """MCP server health check."""
        return {
            "status": "ok",
            "protocol": "mcp",
            "tools_count": len(TOOLS),
            "tools": [t["name"] for t in TOOLS],
        }
