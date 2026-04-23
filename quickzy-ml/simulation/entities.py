"""
FRESHIBY Marketplace Simulation — Entity Generators

Generates the Day 0 state: 1000 users, 50 sellers, 500 products
with realistic distributions matching Indian grocery e-commerce.
"""

import numpy as np
import uuid
from datetime import datetime, timedelta

# ── Categories matching Freshiby schema ──
CATEGORIES = [
    "Fruits & Vegetables", "Dairy & Eggs", "Rice, Flour & Grains",
    "Snacks & Cookies", "Spices & Condiments", "Beverages & Juices",
    "Personal Care", "Household Essentials", "Instant & Ready-to-Eat",
    "Baby & Pet Care",
]

CATEGORY_WEIGHTS = [0.18, 0.14, 0.12, 0.11, 0.09, 0.09, 0.07, 0.07, 0.08, 0.05]

CITIES = [
    ("Mumbai", 19.07, 72.87, 0.20), ("Delhi", 28.61, 77.20, 0.18),
    ("Bangalore", 12.97, 77.59, 0.15), ("Hyderabad", 17.38, 78.47, 0.12),
    ("Chennai", 13.08, 80.27, 0.10), ("Pune", 18.52, 73.85, 0.08),
    ("Kolkata", 22.57, 88.36, 0.07), ("Ahmedabad", 23.02, 72.57, 0.05),
    ("Jaipur", 26.91, 75.78, 0.03), ("Lucknow", 26.84, 80.94, 0.02),
]

PRODUCT_NAMES = {
    "Fruits & Vegetables": ["Tomato", "Onion", "Potato", "Banana", "Apple", "Spinach",
        "Carrot", "Cucumber", "Mango", "Capsicum", "Broccoli", "Ginger",
        "Lemon", "Watermelon", "Grapes", "Pomegranate", "Peas", "Cauliflower"],
    "Dairy & Eggs": ["Amul Milk 1L", "Curd 400g", "Paneer 200g", "Eggs 12pc",
        "Butter 100g", "Cheese Slice", "Cream 200ml", "Buttermilk 1L",
        "Ghee 500ml", "Yogurt Cup"],
    "Rice, Flour & Grains": ["Basmati Rice 5kg", "Wheat Flour 5kg", "Toor Dal 1kg",
        "Moong Dal 1kg", "Poha 500g", "Oats 1kg", "Besan 500g", "Maida 1kg",
        "Sooji 500g", "Brown Rice 1kg"],
    "Snacks & Cookies": ["Lays Classic", "Kurkure", "Parle-G", "Oreo",
        "Haldiram Mixture", "Good Day Butter", "Dark Fantasy", "Bingo",
        "Monaco", "Hide & Seek"],
    "Spices & Condiments": ["Turmeric 100g", "Red Chilli 100g", "Garam Masala",
        "Cumin Seeds", "Salt 1kg", "Mustard Oil 1L", "Soy Sauce",
        "Tomato Ketchup", "Pickle 500g", "Coriander Powder"],
    "Beverages & Juices": ["Coca-Cola 750ml", "Pepsi 750ml", "Real Mango Juice",
        "Tropicana Orange", "Bisleri Water 1L", "Red Bull", "Frooti",
        "Green Tea 25bags", "Filter Coffee 200g", "Horlicks 500g"],
    "Personal Care": ["Dove Soap", "Head & Shoulders", "Colgate 150g",
        "Dettol Handwash", "Nivea Cream", "Vaseline", "Pantene Shampoo",
        "Gillette Razor", "Whisper Ultra", "Lux Bodywash"],
    "Household Essentials": ["Vim Bar", "Surf Excel 1kg", "Harpic 500ml",
        "Colin Glass Cleaner", "Garbage Bags", "Lizol 500ml", "Scotch Brite",
        "Phenyl 1L", "Room Freshener", "Tissue Box"],
    "Instant & Ready-to-Eat": ["Maggi 2min", "Cup Noodles", "MTR Poha",
        "Knorr Soup", "Pasta 500g", "Cornflakes 500g", "Bread",
        "Jam 200g", "Peanut Butter", "Muesli 500g"],
    "Baby & Pet Care": ["Cerelac 300g", "Pampers 20pc", "Johnson Baby Oil",
        "Pedigree 1kg", "Whiskas 500g", "Baby Wipes 80pc",
        "Lactogen 400g", "Huggies 26pc", "Baby Lotion", "Cat Litter 5kg"],
}

SHELF_LIFE_DAYS = {
    "Fruits & Vegetables": (3, 10), "Dairy & Eggs": (5, 21),
    "Rice, Flour & Grains": (180, 365), "Snacks & Cookies": (90, 270),
    "Spices & Condiments": (180, 540), "Beverages & Juices": (30, 180),
    "Personal Care": (365, 730), "Household Essentials": (365, 730),
    "Instant & Ready-to-Eat": (60, 365), "Baby & Pet Care": (180, 540),
}

UNITS = {
    "Fruits & Vegetables": "1 kg", "Dairy & Eggs": "1 pack",
    "Rice, Flour & Grains": "1 kg", "Snacks & Cookies": "1 pack",
    "Spices & Condiments": "1 pack", "Beverages & Juices": "1 bottle",
    "Personal Care": "1 unit", "Household Essentials": "1 unit",
    "Instant & Ready-to-Eat": "1 pack", "Baby & Pet Care": "1 pack",
}


def generate_users(n=1000, start_date=None):
    """Generate users with realistic Indian grocery shopper profiles."""
    rng = np.random.default_rng(42)
    start_date = start_date or datetime(2026, 1, 1)

    # Income distribution (log-normal, India grocery app demographic)
    monthly_income = rng.lognormal(mean=10.5, sigma=0.6, size=n).clip(15000, 500000)

    # City assignment (weighted)
    city_names = [c[0] for c in CITIES]
    city_probs = [c[3] for c in CITIES]
    city_idx = rng.choice(len(CITIES), size=n, p=city_probs)

    users = []
    for i in range(n):
        ci = city_idx[i]
        income = monthly_income[i]

        # Price sensitivity inversely correlated with income
        price_sensitivity = float(np.clip(1.0 - (income - 15000) / 485000, 0.1, 0.95))

        # Category preferences (Dirichlet — everyone is different)
        alpha = np.array(CATEGORY_WEIGHTS) * rng.uniform(0.5, 3.0, len(CATEGORIES))
        cat_prefs = rng.dirichlet(alpha).tolist()

        # Join date: most users exist from day 0, some join later
        days_offset = int(rng.exponential(5)) if rng.random() > 0.7 else 0
        join_date = start_date + timedelta(days=min(days_offset, 89))

        users.append({
            "user_id": f"U{i:04d}",
            "name": f"User_{i}",
            "city": city_names[ci],
            "latitude": CITIES[ci][1] + rng.normal(0, 0.02),
            "longitude": CITIES[ci][2] + rng.normal(0, 0.02),
            "monthly_income": round(income, 0),
            "price_sensitivity": round(price_sensitivity, 3),
            "category_preferences": cat_prefs,
            "brand_loyalty": round(rng.beta(2, 5), 3),  # Starts low
            "session_frequency": round(rng.lognormal(0.5, 0.7), 2),  # Sessions/week
            "avg_basket_size": round(rng.lognormal(1.2, 0.5), 1),
            "churn_probability": round(rng.beta(1, 15), 4),  # ~6% baseline
            "is_active": True,
            "is_bulk_buyer": bool(rng.random() < 0.05),
            "is_impulse_buyer": bool(rng.random() < 0.15),
            "total_orders": 0,
            "total_spent": 0.0,
            "join_date": join_date.isoformat(),
            "last_active": join_date.isoformat(),
        })

    return users


def generate_sellers(n=50, start_date=None):
    """Generate sellers with realistic store profiles."""
    rng = np.random.default_rng(123)
    start_date = start_date or datetime(2026, 1, 1)

    city_names = [c[0] for c in CITIES]
    city_probs = [c[3] for c in CITIES]
    city_idx = rng.choice(len(CITIES), size=n, p=city_probs)

    tiers = rng.choice(["gold", "silver", "new"], size=n, p=[0.1, 0.3, 0.6])

    sellers = []
    for i in range(n):
        ci = city_idx[i]
        tier = tiers[i]

        # Primary categories (1-3 per seller)
        n_cats = rng.choice([1, 2, 3], p=[0.3, 0.5, 0.2])
        primary_cats = rng.choice(CATEGORIES, size=n_cats, replace=False).tolist()

        sellers.append({
            "seller_id": f"S{i:03d}",
            "store_name": f"FreshMart_{i}",
            "city": city_names[ci],
            "latitude": CITIES[ci][1] + rng.normal(0, 0.03),
            "longitude": CITIES[ci][2] + rng.normal(0, 0.03),
            "tier": tier,
            "primary_categories": primary_cats,
            "pricing_strategy": rng.choice(["competitive", "premium", "value"], p=[0.5, 0.2, 0.3]),
            "fulfillment_speed_hours": round(rng.lognormal(0.5, 0.4), 1),
            "reliability_score": round(rng.beta(8, 2), 3),
            "rating": round(rng.beta(7, 2) * 5, 1),
            "restock_frequency_days": int(rng.choice([1, 2, 3, 7], p=[0.3, 0.4, 0.2, 0.1])),
            "margin_target": round(rng.uniform(0.08, 0.25), 3),
            "total_orders": 0,
            "revenue": 0.0,
            "refund_count": 0,
            "is_active": True,
            "join_date": start_date.isoformat(),
        })

    return sellers


def generate_products(sellers, n=500, start_date=None):
    """Generate products distributed across sellers with realistic pricing."""
    rng = np.random.default_rng(456)
    start_date = start_date or datetime(2026, 1, 1)

    # Base prices per category (₹)
    BASE_PRICES = {
        "Fruits & Vegetables": (20, 150), "Dairy & Eggs": (30, 250),
        "Rice, Flour & Grains": (50, 600), "Snacks & Cookies": (10, 200),
        "Spices & Condiments": (20, 300), "Beverages & Juices": (15, 350),
        "Personal Care": (30, 500), "Household Essentials": (20, 400),
        "Instant & Ready-to-Eat": (10, 300), "Baby & Pet Care": (100, 800),
    }

    products = []
    for i in range(n):
        # Assign to a random seller
        seller = sellers[rng.integers(len(sellers))]

        # Pick category (prefer seller's primary categories)
        if rng.random() < 0.7 and seller["primary_categories"]:
            category = rng.choice(seller["primary_categories"])
        else:
            category = rng.choice(CATEGORIES, p=CATEGORY_WEIGHTS)

        # Pick product name
        names_pool = PRODUCT_NAMES.get(category, ["Generic Product"])
        name = rng.choice(names_pool)

        # Price: log-normal within category range
        low, high = BASE_PRICES[category]
        base_price = round(rng.uniform(low, high), 0)

        # Seller margin
        if seller["pricing_strategy"] == "premium":
            base_price *= rng.uniform(1.05, 1.20)
        elif seller["pricing_strategy"] == "value":
            base_price *= rng.uniform(0.85, 0.98)

        base_price = round(max(5, base_price), 0)

        # Initial stock (log-normal)
        initial_stock = int(np.clip(rng.lognormal(3.5, 0.8), 5, 500))

        # Popularity score (power-law: few popular, many niche)
        popularity = round(rng.pareto(1.5) + 1, 3)

        # Shelf life
        sl_range = SHELF_LIFE_DAYS.get(category, (90, 365))
        shelf_life = int(rng.uniform(*sl_range))

        products.append({
            "product_id": f"P{i:04d}",
            "name": f"{name}",
            "category": category,
            "seller_id": seller["seller_id"],
            "city": seller["city"],
            "unit": UNITS.get(category, "1 unit"),
            "base_price": base_price,
            "current_price": base_price,
            "cost_price": round(base_price * rng.uniform(0.55, 0.82), 0),
            "discount_percent": 0,
            "stock": initial_stock,
            "max_stock": int(initial_stock * rng.uniform(1.5, 3)),
            "shelf_life_days": shelf_life,
            "popularity_score": popularity,
            "views": 0,
            "purchases": 0,
            "rating": round(rng.beta(6, 2) * 5, 1),
            "review_count": 0,
            "is_active": True,
            "created_at": start_date.isoformat(),
            "expires_at": (start_date + timedelta(days=shelf_life)).isoformat(),
        })

    return products
