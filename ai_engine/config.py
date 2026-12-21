"""Paths, vocabularies and the retraining policy for the FoodBridge AI engine."""
import os
from pathlib import Path

AI_DIR = Path(__file__).resolve().parent
ROOT = AI_DIR.parent
DATASETS = AI_DIR / "datasets"
SAVED = Path(os.getenv("AI_MODELS_DIR", AI_DIR / "saved_models"))
EVALUATION = AI_DIR / "evaluation"
SEED = 42

# Same vocabularies as the app, so models see exactly what the platform stores.
BUSINESS_TYPES = ["restaurant", "hotel", "supermarket", "bakery", "event_organizer", "other_food_business"]
CATEGORIES = ["cooked_meals", "bakery", "produce", "dairy", "packaged", "beverages", "other"]

# Waste-risk label thresholds on the share of servings still unclaimed at expiry.
RISK_HIGH_AT = 0.50
RISK_MEDIUM_AT = 0.20
RISK_LABELS = ["low", "medium", "high"]

# Retraining policy: never retrain on every listing; need enough NEW verified real rows,
# and a candidate only replaces the active model if it is better on REAL held-out data.
MIN_NEW_REAL_ROWS = {"surplus": 200, "demand": 300, "waste_risk": 300}
MIN_REAL_HOLDOUT_ROWS = 60
PROMOTE_IF_BETTER_BY = 0.02        # candidate error must be at least 2% lower than the active model's
