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

ALL_MODELS = {
    "demand": demand_model,
    "churn": churn_model,
    "sales": sales_model,
    "collab": collab_model,
    "content": content_model,
    "sequence": sequence_model,
}


def _train_models():
    """Train all models on current data. Runs in background thread."""
    try:
        db = get_db()
        print("[ML] Starting model training...")

        # Try loading saved models first
        for model in [demand_model, churn_model, sales_model, collab_model, content_model, sequence_model]:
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
        for model in [demand_model, churn_model, sales_model, collab_model, content_model, sequence_model]:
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


@app.post("/retrain")
async def retrain_models():
    """Trigger model retraining (for admin/scheduler use)."""
    import threading
    thread = threading.Thread(target=_train_models, daemon=True)
    thread.start()
    return {"status": "retraining_started"}


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    host = os.getenv("HOST", "0.0.0.0")
    uvicorn.run("api.main:app", host=host, port=port, reload=True)
