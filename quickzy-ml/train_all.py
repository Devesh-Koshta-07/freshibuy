"""
FRESHIBY ML — Master Training Script
Trains all models in sequence. Can be triggered manually or via GitHub Actions.

Usage: python train_all.py
"""

import os
import sys
import time
from dotenv import load_dotenv

# Add project root to path
sys.path.insert(0, os.path.dirname(__file__))
load_dotenv()

from api.db import get_db, close_db
from models.demand_forecast import DemandForecaster
from models.churn_prediction import ChurnPredictor
from models.sales_trend import SalesTrendPredictor
from models.collab_filter import CollaborativeFilter
from models.content_based import ContentBasedFilter
from models.sequence_model import SequencePredictor


def train_all():
    """Train all models and save to disk."""
    print("=" * 60)
    print("  FRESHIBY ML — Model Training Pipeline")
    print("=" * 60)

    db = get_db()
    start = time.time()
    results = {}

    models_to_train = [
        ("Collaborative Filtering", CollaborativeFilter()),
        ("Content-Based Filtering", ContentBasedFilter()),
        ("Sequence Model", SequencePredictor()),
        ("Churn Predictor", ChurnPredictor()),
        ("Demand Forecaster", DemandForecaster()),
        ("Sales Trend Predictor", SalesTrendPredictor()),
    ]

    for name, model in models_to_train:
        print(f"\n{'─' * 40}")
        print(f"Training: {name}")
        model_start = time.time()

        try:
            model.train(db)
            model.save()
            elapsed = time.time() - model_start
            results[name] = {"status": "✅ Success", "time": f"{elapsed:.1f}s", "trained": model.is_trained}
            print(f"  ✅ Completed in {elapsed:.1f}s (trained={model.is_trained})")
        except Exception as e:
            elapsed = time.time() - model_start
            results[name] = {"status": f"❌ Failed: {e}", "time": f"{elapsed:.1f}s", "trained": False}
            print(f"  ❌ Failed in {elapsed:.1f}s: {e}")

    # Summary
    total_time = time.time() - start
    print(f"\n{'=' * 60}")
    print(f"  Training Complete — {total_time:.1f}s total")
    print(f"{'=' * 60}")

    for name, result in results.items():
        status = "✅" if result["trained"] else "⚠️"
        print(f"  {status} {name}: {result['time']}")

    trained_count = sum(1 for r in results.values() if r["trained"])
    print(f"\n  {trained_count}/{len(results)} models trained successfully")

    close_db()
    return results


if __name__ == "__main__":
    train_all()
