"""
Prediction Engine — Core chatbot intelligence.
Fetches user data, gets ML model outputs, builds context injection prompt,
calls LLM, and returns natural language predictions.
"""

from datetime import datetime, timedelta
from chatbot.llm_client import LLMClient

llm_client = LLMClient()


SYSTEM_PROMPT_TEMPLATE = """You are FRESHIBY's personal prediction assistant.
You have access to this user's real grocery shopping data. Use it to give highly accurate, specific predictions.

CRITICAL RULES:
1. Always cite specific numbers from their data to back up your prediction.
2. Never give vague predictions like "you might need milk soon". Instead say "Based on your 6-day average purchase cycle, you are likely due for milk in the next 1-2 days."
3. If the data is insufficient for a confident prediction, say so honestly and explain what data would help.
4. Keep responses concise but insightful — aim for 2-4 sentences.
5. If the user asks something outside of grocery/shopping predictions in Normal Mode, respond helpfully as a general assistant.
6. Include a confidence percentage when making predictions (e.g., "Confidence: 85%").

USER DATA:
- Total orders placed: {total_orders}
- Average order frequency: every {avg_days_between_orders} days
- Last order: {days_since_last_order} days ago
- Top 5 most purchased products: {top_products}
- Monthly spend average: Rs. {avg_monthly_spend}
- Churn risk score: {churn_score}/100 (0=very active, 100=likely to leave)
- Predicted next order date: {predicted_next_order}
- Household size: {household_size}
- Dietary preferences: {dietary_preferences}
- Monthly grocery budget: Rs. {monthly_budget}
- Frequently replenished items: {replenishment_items}
- Current month spend so far: Rs. {current_month_spend}
- Category shopping pattern: {category_pattern}

RECENT CONVERSATION CONTEXT:
{conversation_notes}
"""

NORMAL_MODE_PROMPT = """You are FRESHIBY's friendly customer support assistant.
Help users with general queries about their orders, products, store information, and grocery shopping tips.
Keep responses concise, friendly, and helpful. If a user asks a prediction-type question, suggest they switch to Prediction Mode for a more accurate answer."""


async def generate_prediction(
    user_id: str,
    question: str,
    mode: str,
    db,
    models: dict,
) -> dict:
    """
    Generate a prediction or support response.

    Args:
        user_id: MongoDB user ID
        question: User's question
        mode: "prediction" or "normal"
        db: MongoDB database connection
        models: dict of loaded ML models
    """
    if mode == "normal":
        return await _handle_normal_mode(question)

    return await _handle_prediction_mode(user_id, question, db, models)


async def _handle_normal_mode(question: str) -> dict:
    """Handle normal support mode — just LLM with basic system prompt."""
    response = await llm_client.generate(NORMAL_MODE_PROMPT, question)
    return {
        "answer": response,
        "mode": "normal",
        "confidence": None,
    }


async def _handle_prediction_mode(
    user_id: str, question: str, db, models: dict
) -> dict:
    """Handle prediction mode — full context injection pipeline."""

    # Step 1: Fetch user's data from MongoDB
    user_data = await _fetch_user_data(user_id, db)

    # Step 2: Get ML model outputs for this user
    ml_outputs = _get_ml_outputs(user_id, db, models)

    # Step 3: Merge user data with ML outputs
    context = {**user_data, **ml_outputs}

    # Step 4: Build the context-injected prompt
    system_prompt = SYSTEM_PROMPT_TEMPLATE.format(**context)

    # Step 5: Call LLM with full context
    response = await llm_client.generate(system_prompt, question)

    # Step 6: Extract confidence if mentioned in response
    confidence = _extract_confidence(response)

    return {
        "answer": response,
        "mode": "prediction",
        "confidence": confidence,
        "data_points_used": len([v for v in context.values() if v and v != "N/A"]),
    }


async def _fetch_user_data(user_id: str, db) -> dict:
    """Fetch comprehensive user data from MongoDB."""
    from bson import ObjectId

    data = {
        "total_orders": 0,
        "avg_days_between_orders": "N/A",
        "days_since_last_order": "N/A",
        "top_products": "No purchase history yet",
        "avg_monthly_spend": "0",
        "churn_score": "N/A",
        "predicted_next_order": "N/A",
        "household_size": "Not specified",
        "dietary_preferences": "Not specified",
        "monthly_budget": "Not specified",
        "replenishment_items": "N/A",
        "current_month_spend": "0",
        "category_pattern": "N/A",
        "conversation_notes": "No previous conversations",
    }

    try:
        uid = ObjectId(user_id) if len(user_id) == 24 else user_id

        # Get orders
        orders = list(
            db["orders"]
            .find(
                {"user": uid, "status": {"$ne": "cancelled"}},
                {"totalAmount": 1, "createdAt": 1, "items": 1},
            )
            .sort("createdAt", -1)
        )

        if orders:
            data["total_orders"] = len(orders)

            # Days since last order
            last_date = orders[0].get("createdAt", datetime.now())
            data["days_since_last_order"] = str((datetime.now() - last_date).days)

            # Average days between orders
            if len(orders) > 1:
                dates = sorted(
                    [o.get("createdAt", datetime.now()) for o in orders]
                )
                gaps = [(dates[i + 1] - dates[i]).days for i in range(len(dates) - 1)]
                avg_gap = sum(gaps) / len(gaps)
                data["avg_days_between_orders"] = str(round(avg_gap, 1))

            # Top products
            from collections import Counter

            product_counter: Counter = Counter()
            for order in orders:
                for item in order.get("items", []):
                    name = item.get("name", "Unknown")
                    product_counter[name] += item.get("quantity", 1)

            top = product_counter.most_common(5)
            data["top_products"] = ", ".join(
                [f"{name} ({count}x)" for name, count in top]
            )

            # Average monthly spend
            amounts = [o.get("totalAmount", 0) for o in orders]
            if len(orders) > 1:
                date_range = (
                    max(o.get("createdAt", datetime.now()) for o in orders)
                    - min(o.get("createdAt", datetime.now()) for o in orders)
                )
                months = max(1, date_range.days / 30)
                data["avg_monthly_spend"] = str(round(sum(amounts) / months, 2))
            else:
                data["avg_monthly_spend"] = str(round(sum(amounts), 2))

            # Current month spend
            month_start = datetime.now().replace(day=1, hour=0, minute=0, second=0)
            current_month_orders = [
                o for o in orders if o.get("createdAt", datetime.min) >= month_start
            ]
            current_spend = sum(
                o.get("totalAmount", 0) for o in current_month_orders
            )
            data["current_month_spend"] = str(round(current_spend, 2))

            # Category pattern
            cat_counter: Counter = Counter()
            for order in orders:
                for item in order.get("items", []):
                    name = item.get("name", "")
                    if name:
                        cat_counter[name[:25]] += 1
            top_cats = cat_counter.most_common(5)
            data["category_pattern"] = ", ".join(
                [f"{cat} ({cnt})" for cat, cnt in top_cats]
            )

        # Get prediction profile
        profile = db["userpredictionprofiles"].find_one({"userId": uid})
        if profile:
            if profile.get("householdSize"):
                data["household_size"] = str(profile["householdSize"])
            if profile.get("dietaryPreferences"):
                data["dietary_preferences"] = ", ".join(
                    profile["dietaryPreferences"]
                )
            if profile.get("monthlyGroceryBudget"):
                data["monthly_budget"] = str(profile["monthlyGroceryBudget"])
            if profile.get("churnRiskScore") is not None:
                data["churn_score"] = str(profile["churnRiskScore"])
            if profile.get("predictedNextOrderDate"):
                data["predicted_next_order"] = profile[
                    "predictedNextOrderDate"
                ].strftime("%B %d, %Y")
            if profile.get("conversationNotes"):
                data["conversation_notes"] = " | ".join(
                    profile["conversationNotes"][-5:]
                )

    except Exception as e:
        print(f"[PredictionEngine] Error fetching user data: {e}")

    return data


def _get_ml_outputs(user_id: str, db, models: dict) -> dict:
    """Get relevant ML model outputs for this user."""
    outputs = {}

    try:
        # Churn prediction
        churn_model = models.get("churn")
        if churn_model:
            churn_result = churn_model.predict_user(db, user_id)
            outputs["churn_score"] = str(churn_result.get("churn_score", "N/A"))

        # Sequence model — replenishment items
        seq_model = models.get("sequence")
        if seq_model:
            replenishment = seq_model.get_replenishment_items(user_id)
            if replenishment:
                outputs["replenishment_items"] = ", ".join(
                    [
                        f"{r['product_name']} ({r['purchase_frequency']}% of orders)"
                        for r in replenishment[:5]
                    ]
                )

        # Demand forecast — can inform price/availability predictions
        demand_model = models.get("demand")
        if demand_model and demand_model.is_trained:
            # Used indirectly in the system prompt context
            pass

    except Exception as e:
        print(f"[PredictionEngine] ML output error: {e}")

    return outputs


def _extract_confidence(response: str) -> int | None:
    """Try to extract a confidence percentage from the LLM response."""
    import re

    patterns = [
        r"[Cc]onfidence:\s*(\d{1,3})%",
        r"(\d{1,3})%\s*confiden",
        r"(\d{1,3})%\s*certain",
        r"(\d{1,3})%\s*likely",
    ]
    for pattern in patterns:
        match = re.search(pattern, response)
        if match:
            val = int(match.group(1))
            if 0 <= val <= 100:
                return val
    return None
