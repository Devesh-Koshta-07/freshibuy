"""
FRESHIBY ML Microservice — MongoDB Connection Manager
Connects to the same MongoDB instance as the main FRESHIBY app.
"""

import os
from pymongo import MongoClient
from pymongo.database import Database
from dotenv import load_dotenv

load_dotenv()

_client: MongoClient | None = None
_db: Database | None = None


def get_db() -> Database:
    """Get the MongoDB database connection (singleton)."""
    global _client, _db

    if _db is not None:
        return _db

    mongodb_url = os.getenv("MONGODB_URL")
    if not mongodb_url:
        raise RuntimeError("MONGODB_URL environment variable is not set")

    _client = MongoClient(mongodb_url, serverSelectionTimeoutMS=10000)

    # Extract database name from the connection string, default to "quickzy"
    db_name = "quickzy"
    if "/" in mongodb_url.split("?")[0]:
        path_part = mongodb_url.split("?")[0].rsplit("/", 1)[-1]
        if path_part:
            db_name = path_part

    _db = _client[db_name]

    # Verify connection
    _client.admin.command("ping")
    print(f"[DB] Connected to MongoDB database: {db_name}")

    return _db


def close_db():
    """Close the MongoDB connection."""
    global _client, _db
    if _client:
        _client.close()
        _client = None
        _db = None
        print("[DB] MongoDB connection closed")
