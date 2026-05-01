"""
Prediction Engine — Core chatbot intelligence.
Fetches user data, gets ML model outputs, builds context injection prompt,
calls LLM, and returns natural language predictions.
"""

from datetime import datetime, timedelta
from chatbot.llm_client import LLMClient
from chatbot.rag_retriever import rag_retrieve

llm_client = LLMClient()


SYSTEM_PROMPT_TEMPLATE = """You are FRESHIBY's personal prediction assistant.
You have access to this user's real grocery shopping data. Use it to give highly accurate, specific predictions.

CRITICAL RULES:
1. Always cite specific numbers from their data to back up your prediction.
2. Never give vague predictions like "you might need milk soon". Instead say "Based on your 6-day average purchase cycle, you are likely due for milk in the next 1-2 days."
3. If the data is insufficient for a confident prediction, say so honestly and explain what data would help.
4. Keep responses concise but insightful — aim for 2-4 sentences.
5. If the user asks to place an order, first ask for any missing details (product name, quantity, delivery address). Once you have all the details, you MUST output exactly this text format at the end of your message: [PLACE_ORDER: "Product Name" | Quantity]
6. Include a confidence percentage when making predictions (e.g., "Confidence: 85%").
7. Know who you are talking to and adapt your tone. You are talking to a user with role: {user_role}.

USER INFO:
- Name: {user_name}
- Role: {user_role}

SITE INFO:
Freshiby is a Demand-First Grocery Delivery Marketplace. It features regular purchasing, pre-ordering via a demand engine (FreshPulse), Group Buys, and dynamic pricing. Roles include user, admin, delivery, and seller.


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
FRESHIBY is a Demand-First Grocery Delivery Marketplace featuring regular purchasing, pre-ordering via a demand engine (FreshPulse), Group Buys, and dynamic pricing.
You are talking to a user with the role: {user_role}. Their name is {user_name}.
Help users with general queries about their orders, products, store information, and grocery shopping tips.
If the user asks to place an order, first ask for any missing details (product name, quantity). Once you have all the details, you MUST output exactly this text format at the end of your message: [PLACE_ORDER: "Product Name" | Quantity]
Keep responses concise, friendly, and helpful. If a user asks a prediction-type question, suggest they switch to Prediction Mode for a more accurate answer.

RELEVANT CONTEXT (from database retrieval):
Query Intent: {rag_intent}
{rag_context}

Use the above context to give accurate, data-backed answers. If the context contains product information, cite prices and stock levels. If it has demand/trend data, mention what's popular."""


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
        user_data = await _fetch_user_data(user_id, db)
        user_data["user_id"] = user_id
        user_data["db"] = db
        return await _handle_normal_mode(question, user_data)

    return await _handle_prediction_mode(user_id, question, db, models)


async def _handle_normal_mode(question: str, user_data: dict) -> dict:
    """Handle normal support mode — RAG-augmented LLM."""
    # RAG: Retrieve relevant context
    rag_result = {"intent": "general", "context": "No additional context.", "sources": {}}
    try:
        rag_result = await rag_retrieve(
            query=question,
            user_id=user_data.get("user_id", "anonymous"),
            db=user_data.get("db"),
        )
    except Exception as e:
        print(f"[RAG] Retrieval error (non-fatal): {e}")

    prompt = NORMAL_MODE_PROMPT.format(
        user_role=user_data.get("user_role", "user"),
        user_name=user_data.get("user_name", "User"),
        rag_intent=rag_result.get("intent", "general"),
        rag_context=rag_result.get("context", "No context available."),
    )
    response = await llm_client.generate(prompt, question)
    
    # Process order triggers
    response, order_placed = await _process_order_trigger(response, user_data.get("user_id"), user_data.get("db"))
    
    return {
        "answer": response,
        "mode": "normal",
        "confidence": None,
        "rag_sources": rag_result.get("sources", {}),
        "rag_intent": rag_result.get("intent", "general"),
    }


async def _handle_prediction_mode(
    user_id: str, question: str, db, models: dict
) -> dict:
    """Handle prediction mode — RAG + ML context injection pipeline."""

    # Step 1: Fetch user's data from MongoDB
    user_data = await _fetch_user_data(user_id, db)

    # Step 2: Get ML model outputs for this user
    ml_outputs = _get_ml_outputs(user_id, db, models)

    # Step 3: RAG — retrieve relevant context
    rag_result = {"intent": "general", "context": "", "sources": {}}
    try:
        rag_result = await rag_retrieve(query=question, user_id=user_id, db=db)
    except Exception as e:
        print(f"[RAG] Prediction retrieval error: {e}")

    # Step 4: Merge all context
    context = {**user_data, **ml_outputs}

    # Step 5: Build the context-injected prompt + RAG context
    system_prompt = SYSTEM_PROMPT_TEMPLATE.format(**context)
    if rag_result.get("context"):
        system_prompt += f"\n\nADDITIONAL CONTEXT (RAG Retrieved):\nIntent: {rag_result['intent']}\n{rag_result['context']}"

    # Step 6: Call LLM with full context
    response = await llm_client.generate(system_prompt, question)

    # Process order triggers
    response, order_placed = await _process_order_trigger(response, user_id, db)

    # Step 7: Extract confidence
    confidence = _extract_confidence(response)

    return {
        "answer": response,
        "mode": "prediction",
        "confidence": confidence,
        "data_points_used": len([v for v in context.values() if v and v != "N/A"]),
        "rag_sources": rag_result.get("sources", {}),
        "rag_intent": rag_result.get("intent", "general"),
    }


async def _fetch_user_data(user_id: str, db) -> dict:
    """Fetch comprehensive user data from MongoDB."""
    from bson import ObjectId

    data = {
        "user_name": "User",
        "user_role": "user",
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

        # Get User details
        user = db["users"].find_one({"_id": uid})
        if user:
            data["user_name"] = user.get("name", "User")
            data["user_role"] = user.get("role", "user")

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

async def _process_order_trigger(response: str, user_id: str, db) -> tuple[str, bool]:
    """Parse [PLACE_ORDER: "Product Name" | Quantity] and place order in DB."""
    import re
    from bson import ObjectId
    
    pattern = r"\[PLACE_ORDER:\s*\"?([^\"]+)\"?\s*\|\s*(\d+)\]"
    match = re.search(pattern, response)
    
    if not match:
        return response, False
        
    product_name = match.group(1).strip()
    quantity = int(match.group(2))
    
    # Try to place order
    try:
        uid = ObjectId(user_id) if len(user_id) == 24 else user_id
        
        # Find product
        product = db["productlistings"].find_one({"productName": {"$regex": product_name, "$options": "i"}})
        if not product:
            product = db["products"].find_one({"name": {"$regex": product_name, "$options": "i"}})
            
        if not product:
            response = response.replace(match.group(0), f"\n\n*Note: I tried to place an order for {product_name}, but I couldn't find that product in our catalog.*")
            return response, False
            
        # Create a basic order
        order = {
            "user": uid,
            "items": [{
                "product": product["_id"],
                "name": product.get("productName", product.get("name", "Product")),
                "price": product.get("price", 0),
                "quantity": quantity
            }],
            "totalAmount": product.get("price", 0) * quantity,
            "status": "pending",
            "paymentMethod": "cash_on_delivery",
            "createdAt": datetime.now(),
            "updatedAt": datetime.now(),
            "shippingAddress": {"street": "Default Address", "city": "Unknown"}
        }
        
        db["orders"].insert_one(order)
        
        response = response.replace(match.group(0), f"\n\n✅ **Success!** I've placed an order for {quantity}x {product_name}. Your total is ₹{order['totalAmount']}.")
        return response, True
        
    except Exception as e:
        print(f"[PredictionEngine] Order trigger error: {e}")
        response = response.replace(match.group(0), "\n\n*Note: I encountered an error while trying to place your order. Please try manually.*")
        return response, False
