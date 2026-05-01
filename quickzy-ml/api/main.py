"""
FRESHIBY ML Microservice — FastAPI Server
Exposes prediction, recommendation, and admin analytics endpoints.

Run with: uvicorn api.main:app --host 0.0.0.0 --port 8000 --reload
"""

import os
import sys
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

# Add project root to path so we can import sibling packages
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

load_dotenv()

from api.db import get_db, close_db
from models.demand_forecast import DemandForecaster
from models.churn_prediction import ChurnPredictor
from models.sales_trend import SalesTrendPredictor
from models.inventory_restock import InventoryRestockPredictor
from models.collab_filter import CollaborativeFilter
from models.content_based import ContentBasedFilter
from models.sequence_model import SequencePredictor
from models.reranker import ReRanker
from models.smart_matcher import SmartMatcher
from models.pricing_engine import PricingEngine
from models.fraud_detection import FraudDetector
from models.combo_builder import ComboBuilder
from models.aisle_generator import AisleGenerator
from chatbot.prediction_engine import generate_prediction

# ─── Global model instances ───
demand_model = DemandForecaster()
churn_model = ChurnPredictor()
sales_model = SalesTrendPredictor()
inventory_model = InventoryRestockPredictor()
collab_model = CollaborativeFilter()
content_model = ContentBasedFilter()
sequence_model = SequencePredictor()
reranker = ReRanker()
smart_matcher = SmartMatcher()
pricing_engine = PricingEngine()
fraud_detector = FraudDetector()
combo_builder = ComboBuilder()
aisle_generator = AisleGenerator()

ALL_MODELS = {
    "demand": demand_model,
    "churn": churn_model,
    "sales": sales_model,
    "collab": collab_model,
    "content": content_model,
    "sequence": sequence_model,
    "smart_matcher": smart_matcher,
}


def _train_models():
    """Train all models on current data. Runs in background thread."""
    try:
        db = get_db()
        print("[ML] Starting model training...")

        # Try loading saved models first
        for model in [demand_model, churn_model, sales_model, collab_model, content_model, sequence_model, smart_matcher, pricing_engine, fraud_detector, combo_builder]:
            try:
                model.load()
            except Exception:
                pass

        # Retrain models that aren't loaded
        if not collab_model.is_trained:
            print("[ML] Training collaborative filtering...")
            collab_model.train(db)
            collab_model.save()

        if not content_model.is_trained:
            print("[ML] Training content-based filtering...")
            content_model.train(db)
            content_model.save()

        if not sequence_model.is_trained:
            print("[ML] Training sequence model...")
            sequence_model.train(db)
            sequence_model.save()

        if not churn_model.is_trained:
            print("[ML] Training churn predictor...")
            churn_model.train(db)
            churn_model.save()

        if not demand_model.is_trained:
            print("[ML] Training demand forecaster...")
            demand_model.train(db)
            demand_model.save()

        if not sales_model.is_trained:
            print("[ML] Training sales trend predictor...")
            sales_model.train(db)
            sales_model.save()

        if not smart_matcher.is_trained:
            print("[ML] Training smart matcher...")
            smart_matcher.train(db)
            smart_matcher.save()

        if not pricing_engine.is_trained:
            print("[ML] Training pricing engine...")
            pricing_engine.train(db)
            pricing_engine.save()

        if not fraud_detector.is_trained:
            print("[ML] Training fraud detector...")
            fraud_detector.train(db)
            fraud_detector.save()

        if not combo_builder.is_trained:
            print("[ML] Training combo builder...")
            combo_builder.train(db)
            combo_builder.save()

        print("[ML] All models ready!")

    except Exception as e:
        print(f"[ML] Training error (non-fatal, service still runs): {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: connect to DB and optionally train models. Shutdown: close DB."""
    # Run training in a background thread so the server starts immediately ONLY if enabled
    train_on_startup = os.getenv("TRAIN_ON_STARTUP", "true").lower() == "true"
    
    if train_on_startup:
        import threading
        training_thread = threading.Thread(target=_train_models, daemon=True)
        training_thread.start()
    else:
        print("[ML] Skipping background training on startup (TRAIN_ON_STARTUP is false)")
        # Load saved models sequentially instead
        for model in [demand_model, churn_model, sales_model, collab_model, content_model, sequence_model, smart_matcher, pricing_engine, fraud_detector, combo_builder]:
            try:
                model.load()
            except Exception:
                pass

    yield
    close_db()


app = FastAPI(
    title="FRESHIBY ML Service",
    description="AI-powered recommendation & prediction microservice for FRESHIBY grocery platform",
    version="1.0.0",
    lifespan=lifespan,
)

# Register B2B Demand Intelligence routes
from api.b2b_routes import router as b2b_router
app.include_router(b2b_router)

# Register MCP (Model Context Protocol) tool endpoints
from chatbot.mcp_server import register_mcp_routes
register_mcp_routes(app)

# CORS — allow FRESHIBY frontend to call this service
frontend_url = os.getenv("FRONTEND_URL", "*")
origins = [url.strip() for url in frontend_url.split(",")] if frontend_url != "*" else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,  # In production, restrict to your FRESHIBY domain via FRONTEND_URL env var
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Request / Response schemas ───

class PredictRequest(BaseModel):
    user_id: str
    question: str
    mode: str = "prediction"  # "prediction" or "normal"


class PredictResponse(BaseModel):
    answer: str
    mode: str
    confidence: int | None = None
    data_points_used: int | None = None
    rag_sources: dict | None = None
    rag_intent: str | None = None


# ─── Admin: Retrain & Simulation Endpoints ───

class RetrainResponse(BaseModel):
    status: str
    models_trained: list[str]
    errors: list[str]
    elapsed_seconds: float


@app.post("/retrain", response_model=RetrainResponse, tags=["admin"])
async def retrain_models(secret: str = ""):
    """Force-retrain all ML models from current DB data."""
    import time as _time

    admin_key = os.getenv("ML_ADMIN_KEY", "")
    if admin_key and secret != admin_key:
        raise HTTPException(status_code=403, detail="Invalid admin key")

    start = _time.time()
    trained = []
    errors = []

    db = get_db()
    all_models_list = [
        ("collab", collab_model), ("content", content_model),
        ("sequence", sequence_model), ("churn", churn_model),
        ("demand", demand_model), ("sales", sales_model),
        ("smart_matcher", smart_matcher), ("pricing", pricing_engine),
        ("fraud", fraud_detector), ("combo", combo_builder),
    ]

    for name, model in all_models_list:
        try:
            model.train(db)
            model.save()
            trained.append(name)
        except Exception as e:
            errors.append(f"{name}: {str(e)}")

    return RetrainResponse(
        status="complete",
        models_trained=trained,
        errors=errors,
        elapsed_seconds=round(_time.time() - start, 1),
    )


@app.post("/simulate-and-train", response_model=RetrainResponse, tags=["admin"])
async def simulate_and_train(days: int = 90, secret: str = ""):
    """Run marketplace simulation to generate fresh data, then retrain all models."""
    import time as _time

    admin_key = os.getenv("ML_ADMIN_KEY", "")
    if admin_key and secret != admin_key:
        raise HTTPException(status_code=403, detail="Invalid admin key")

    start = _time.time()
    trained = []
    errors = []

    # Step 1: Run simulation
    try:
        from simulation.run_simulation import run as run_sim
        sim_result = run_sim(days=days, seed_mongo=True)
        print(f"[ML] Simulation complete: {sim_result}")
    except Exception as e:
        errors.append(f"simulation: {str(e)}")

    # Step 2: Retrain all models on fresh data
    db = get_db()
    all_models_list = [
        ("collab", collab_model), ("content", content_model),
        ("sequence", sequence_model), ("churn", churn_model),
        ("demand", demand_model), ("sales", sales_model),
        ("smart_matcher", smart_matcher), ("pricing", pricing_engine),
        ("fraud", fraud_detector), ("combo", combo_builder),
    ]

    for name, model in all_models_list:
        try:
            model.train(db)
            model.save()
            trained.append(name)
        except Exception as e:
            errors.append(f"{name}: {str(e)}")

    return RetrainResponse(
        status="complete",
        models_trained=trained,
        errors=errors,
        elapsed_seconds=round(_time.time() - start, 1),
    )



class RecommendRequest(BaseModel):
    user_id: str
    context: str = "homepage"  # "homepage", "product_detail", "cart"
    product_id: str | None = None  # For product detail page
    limit: int = 20


class RecommendResponse(BaseModel):
    recommendations: list[dict]
    source: str


# ─── Endpoints ───

@app.get("/health")
async def health_check():
    """Health check endpoint."""
    from chatbot.llm_client import LLMClient
    llm = LLMClient()
    llm_status = await llm.health_check()

    return {
        "status": "ok",
        "models": {
            "collaborative_filtering": collab_model.is_trained,
            "content_based": content_model.is_trained,
            "sequence_model": sequence_model.is_trained,
            "demand_forecast": demand_model.is_trained,
            "churn_prediction": churn_model.is_trained,
            "sales_trend": sales_model.is_trained,
            "pricing_engine": pricing_engine.is_trained,
            "fraud_detector": fraud_detector.is_trained,
            "combo_builder": combo_builder.is_trained,
            "aisle_generator": aisle_generator.is_ready,
        },
        "llm": llm_status,
    }


@app.post("/predict", response_model=PredictResponse)
async def predict(req: PredictRequest):
    """
    Chatbot prediction endpoint.
    Accepts user_id + question, returns natural language prediction.
    """
    try:
        db = get_db()
        result = await generate_prediction(
            user_id=req.user_id,
            question=req.question,
            mode=req.mode,
            db=db,
            models=ALL_MODELS,
        )
        return PredictResponse(**result)
    except Exception as e:
        print(f"[API] Prediction error: {e}")
        return PredictResponse(
            answer="I'm having trouble processing your request right now. Please try again in a moment.",
            mode=req.mode,
            confidence=None,
        )


@app.post("/recommend", response_model=RecommendResponse)
async def recommend(req: RecommendRequest):
    """
    Get product recommendations for a user.
    Merges candidates from all models and re-ranks.
    """
    try:
        db = get_db()
        candidates = {}

        # Get candidates from each model
        if collab_model.is_trained:
            candidates["collaborative_filtering"] = collab_model.recommend(
                req.user_id, n=50
            )

        if content_model.is_trained:
            if req.context == "product_detail" and req.product_id:
                candidates["content_based"] = content_model.similar_products(
                    req.product_id, n=20
                )
            elif req.context == "frequently_bought_together" and req.product_id:
                # For FBT, we might still want some content similarity but prioritize sequence
                candidates["content_based"] = content_model.similar_products(
                    req.product_id, n=10
                )
            else:
                candidates["content_based"] = content_model.recommend_for_user(
                    db, req.user_id, n=50
                )

        if sequence_model.is_trained:
            if req.context == "frequently_bought_together" and req.product_id:
                # Prioritize products often bought with this one
                candidates["sequence_model"] = sequence_model.get_frequently_bought_together(
                    req.product_id, n=20
                )
            else:
                candidates["sequence_model"] = sequence_model.predict_next_basket(
                    req.user_id, n=50
                )

        # Always add popularity as fallback
        popular = reranker.get_popular_items(db, n=50)

        # Shuffle popularity order per user so each user gets a unique mix
        if popular and req.user_id:
            import hashlib
            seed = int(hashlib.md5(req.user_id.encode()).hexdigest()[:8], 16)
            import random
            rng = random.Random(seed)
            rng.shuffle(popular)
            # Re-score after shuffle so position matters
            for i, item in enumerate(popular):
                item["score"] = float(len(popular) - i)

        candidates["popularity"] = popular

        # Merge and re-rank
        final = reranker.merge_and_rerank(
            candidates, db=db, max_results=req.limit
        )

        return RecommendResponse(
            recommendations=final,
            source="multi_model_reranked",
        )

    except Exception as e:
        print(f"[API] Recommendation error: {e}")
        return RecommendResponse(recommendations=[], source="error")


# ─── Admin endpoints ───

@app.get("/admin/demand-forecast")
async def admin_demand_forecast(days: int = 7):
    """Get demand forecast for admin dashboard."""
    try:
        predictions = demand_model.predict(days=days)
        return {"predictions": predictions, "forecast_days": days}
    except Exception as e:
        return {"predictions": [], "error": str(e)}


@app.get("/admin/sales-trend")
async def admin_sales_trend(days: int = 14):
    """Get sales trend prediction for admin dashboard."""
    try:
        trend = sales_model.predict(days=days)
        return trend
    except Exception as e:
        return {"direction": "unknown", "error": str(e)}


@app.get("/admin/churn-risk")
async def admin_churn_risk():
    """Get churn risk scores for admin dashboard."""
    try:
        db = get_db()
        results = churn_model.predict_all(db)
        return {"at_risk_users": results, "total_analyzed": len(results)}
    except Exception as e:
        return {"at_risk_users": [], "error": str(e)}


@app.get("/admin/inventory-restock")
async def admin_inventory_restock():
    """Get inventory restock urgency for admin dashboard."""
    try:
        db = get_db()
        results = inventory_model.predict(db)
        red = len([r for r in results if r["urgency"] == "red"])
        amber = len([r for r in results if r["urgency"] == "amber"])
        green = len([r for r in results if r["urgency"] == "green"])
        return {
            "products": results,
            "summary": {"red": red, "amber": amber, "green": green},
        }
    except Exception as e:
        return {"products": [], "error": str(e)}


@app.get("/admin/smart-match")
async def smart_match(
    demand_text: str = "",
    category: str = "",
    city: str = "",
    top_n: int = 10,
):
    """Match a demand signal to existing store inventory."""
    if not smart_matcher.is_trained:
        return {"matches": [], "note": "Smart matcher not yet trained."}
    matches = smart_matcher.match_demand_to_products(demand_text, category, city, top_n)
    return {"matches": matches, "query": demand_text}


@app.get("/admin/store-ranking")
async def store_ranking(
    demand_text: str = "",
    category: str = "",
    city: str = "",
):
    """Rank stores by their ability to fulfill a demand signal."""
    if not smart_matcher.is_trained:
        return {"stores": [], "note": "Smart matcher not yet trained."}
    stores = smart_matcher.score_stores_for_demand(demand_text, category, city)
    return {"stores": stores, "query": demand_text}


@app.get("/admin/bulk-match")
async def bulk_match(limit: int = 20):
    """Match top demand requests to existing inventory (for StockThisWidget)."""
    if not smart_matcher.is_trained:
        return {"matches": [], "note": "Smart matcher not yet trained."}
    db = get_db()
    results = smart_matcher.bulk_match(db, limit=limit)
    return {"matches": results, "total": len(results)}


@app.post("/retrain")
async def retrain_models():
    """Trigger model retraining (for admin/scheduler use)."""
    import threading
    thread = threading.Thread(target=_train_models, daemon=True)
    thread.start()
    return {"status": "retraining_started"}


# ──────────────────────────────────────────────
# Pricing Engine Endpoints
# ──────────────────────────────────────────────

class PriceRequest(BaseModel):
    product_id: str
    base_price: float
    stock: int = 0
    demand_count: int = 0
    category: str = ""

class BatchPriceRequest(BaseModel):
    products: list[PriceRequest]

@app.post("/price")
async def dynamic_price(req: PriceRequest):
    """Get dynamic price multiplier for a single product."""
    result = pricing_engine.predict(req.model_dump())
    return result

@app.post("/price/batch")
async def dynamic_price_batch(req: BatchPriceRequest):
    """Get dynamic price multipliers for multiple products."""
    results = pricing_engine.batch_predict([p.model_dump() for p in req.products])
    return {"prices": results, "count": len(results)}


# ──────────────────────────────────────────────
# Fraud Detection Endpoints
# ──────────────────────────────────────────────

class UpvoteFraudCheck(BaseModel):
    user_id: str
    request_id: str
    account_age_days: int = 30
    ip_address: str = ""
    ip_upvote_count: int = 0
    request_velocity: int = 0
    user_upvote_count: int = 0
    user_order_count: int = 0

class RefundFraudCheck(BaseModel):
    store_id: str
    total_orders: int = 0
    refunded_orders: int = 0
    refund_amount_total: float = 0
    gross_amount_total: float = 0

class OrderFraudCheck(BaseModel):
    user_id: str
    order_amount: float = 0
    account_age_days: int = 30
    user_order_count: int = 0
    address: str = ""

@app.post("/fraud/check-upvote")
async def check_upvote_fraud(req: UpvoteFraudCheck):
    """Check if an upvote is legitimate."""
    return fraud_detector.check_upvote(req.model_dump())

@app.post("/fraud/check-refund")
async def check_refund_fraud(req: RefundFraudCheck):
    """Check if a store has suspicious refund patterns."""
    return fraud_detector.check_refund(req.model_dump())

@app.post("/fraud/check-order")
async def check_order_fraud(req: OrderFraudCheck):
    """Check an order for fraud signals."""
    return fraud_detector.check_order(req.model_dump())


# ──────────────────────────────────────────────
# Combo Builder Endpoints
# ──────────────────────────────────────────────

@app.get("/combos")
async def get_combos(product_id: str, max_items: int = 4):
    """Get FBT combo suggestions for an anchor product."""
    if not combo_builder.is_trained:
        return {"anchor": None, "combo_items": [], "note": "Combo builder not trained"}
    return combo_builder.get_combos(product_id, max_items=max_items)

class CartSuggestRequest(BaseModel):
    cart_product_ids: list[str]
    limit: int = 5

@app.post("/combos/cart-suggestions")
async def get_cart_suggestions(req: CartSuggestRequest):
    """Get 'Complete Your Cart' suggestions."""
    if not combo_builder.is_trained:
        return {"suggestions": [], "note": "Combo builder not trained"}
    results = combo_builder.get_cart_suggestions(req.cart_product_ids, limit=req.limit)
    return {"suggestions": results}


# ──────────────────────────────────────────────
# Aisle Generator Endpoints
# ──────────────────────────────────────────────

class AisleRequest(BaseModel):
    user_id: str
    page: str = "dashboard"  # dashboard, for_you, search, cart
    cart_items: list[str] = []
    city: str = ""
    current_product_id: str | None = None

@app.post("/generate-page-layout")
async def generate_page_layout(req: AisleRequest):
    """Generate a personalized page layout with dynamic aisles."""
    db = get_db()
    result = aisle_generator.generate_layout(
        db,
        user_id=req.user_id,
        context={
            "page": req.page,
            "cart_items": req.cart_items,
            "city": req.city,
            "current_product_id": req.current_product_id,
        },
    )
    return result


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    host = os.getenv("HOST", "0.0.0.0")
    uvicorn.run("api.main:app", host=host, port=port, reload=True)
