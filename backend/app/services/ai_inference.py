"""Loads the saved models and turns platform data into predictions. No Firestore access here (repositories pass data in),
so everything in this module is testable offline. Feature engineering is imported from ai_engine.features, the very same
code used in training, so serving can't drift from training."""
import math
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ai_engine import features as F                          # noqa: E402
from ai_engine.models import waste_risk_rules                # noqa: E402
from ai_engine.training import common                        # noqa: E402

from app.utils.errors import DomainError                     # noqa: E402

RETRAIN_CMD = "python -m ai_engine.training.train_all"
_cache: dict = {}


def _load(name: str):
    version = common.active_version(name)
    if not version:
        raise DomainError(503, f"The {name} model hasn't been trained on this machine yet. Run `{RETRAIN_CMD}` in the project folder.")
    hit = _cache.get(name)
    if hit and hit[0] == version:                           # a promoted retrain is picked up without restarting the server
        return hit[1], hit[2]
    meta = common.load_metadata(name, version) or {}
    saved_with = (meta.get("environment") or {}).get("scikit_learn")
    if saved_with != sklearn.__version__:
        raise DomainError(503, f"The {name} model was saved with scikit-learn {saved_with}, but this machine has {sklearn.__version__}. "
                               f"Run `{RETRAIN_CMD}` once to rebuild it (about a minute).")
    try:
        model = common.load_model(name, version)
    except Exception:
        raise DomainError(503, f"The {name} model couldn't be loaded. Run `{RETRAIN_CMD}` to rebuild it.")
    _cache[name] = (version, model, meta)
    return model, meta


def data_basis(meta: dict) -> str:
    t = meta.get("trained_on") or {}
    if t.get("is_synthetic"):
        return "synthetic"
    return "mixed" if t.get("mixed") else "real"


def model_status() -> list[dict]:
    out = []
    for name in ("surplus", "demand", "waste_risk"):
        version = common.active_version(name)
        latest = version or (sorted(p.name for p in (common.model_dir(name)).glob("v[0-9]*"))[-1:] or [None])[0]
        meta = common.load_metadata(name, latest) if latest else None
        entry = {"name": name, "active_version": version, "latest_version": latest, "production_method": "rule_based" if name == "waste_risk" else "trained_model"}
        if not meta:
            entry.update(status="not_trained", note=f"Run `{RETRAIN_CMD}`.")
        else:
            env_ok = (meta.get("environment") or {}).get("scikit_learn") == sklearn.__version__
            entry.update(
                status=("ready" if env_ok else "needs_retrain") if name != "waste_risk" or version else "rule_based",
                trained_at=meta.get("trained_at"), selected_model=meta.get("selected_model"), data_basis=data_basis(meta),
                rows=(meta.get("trained_on") or {}).get("rows"), real_rows=(meta.get("trained_on") or {}).get("real_rows", 0),
                test_metrics=meta.get("test_metrics"), beats_baseline=meta.get("beats_baseline"),
                improvement_over_best_baseline_pct=meta.get("improvement_over_best_baseline_pct"),
                note=meta.get("evaluation_note"))
            if not env_ok:
                entry["note"] = f"Saved with a different scikit-learn version. Run `{RETRAIN_CMD}`."
        out.append(entry)
    return out


# ----------------------------------------------------------------------------------------------- surplus
def confidence_label(half_width: float, scale: float, history_days: int) -> str:
    if history_days < 7:
        return "low"                                         # mostly a typical-business estimate until a week of data exists
    r = half_width / max(scale, 1.0)
    return "high" if r < 0.15 else "medium" if r < 0.30 else "low"


def predict_surplus(*, restaurant_type: str, food_category: str, meals_prepared: int, target_date: date,
                    history: list[dict], weather: dict | None) -> dict:
    model, meta = _load("surplus")
    w = weather or {}
    past = [h for h in history if h["date"] < target_date]                     # never use today or later
    base = {"restaurant_id": "me", "restaurant_type": restaurant_type, "food_category": food_category}
    rows = [{**base, "date": pd.Timestamp(h["date"]), "meals_prepared": h["meals_prepared"], "meals_sold": h["meals_sold"],
             "temp_c": h.get("temp_c"), "rainfall_mm": h.get("rainfall_mm"), "humidity_pct": h.get("humidity_pct")} for h in past]
    rows.append({**base, "date": pd.Timestamp(target_date), "meals_prepared": meals_prepared, "meals_sold": np.nan,
                 "temp_c": w.get("temp_c"), "rainfall_mm": w.get("rainfall_mm"), "humidity_pct": w.get("humidity_pct")})
    f = F.build_surplus(pd.DataFrame(rows), with_target=False)
    row = f[f["date"] == pd.Timestamp(target_date)].tail(1)
    raw = float(model.predict(row[meta["num_features"] + meta["cat_features"]])[0])
    pred = min(max(0.0, raw), float(meals_prepared))                           # surplus can't be negative or above what was prepared

    q = meta["interval"]["abs_residual_quantiles_validation"]
    low, high = max(0.0, pred - q["q80"]), min(float(meals_prepared), pred + q["q80"])
    recommended = int(math.floor(max(0.0, pred - q["q50"])))
    n_hist = len([h for h in past if h.get("meals_sold") is not None])
    return {
        "predicted_surplus_meals": round(pred, 1), "expected_unsold_meals": int(round(pred)),
        "recommended_listing_quantity": recommended,
        "interval_80": {"low": round(low, 1), "high": round(high, 1)},
        "confidence": confidence_label(q["q80"], meals_prepared, n_hist),
        "explanation": (f"Based on {n_hist} day(s) of your recorded sales, the weekday and weather, we expect about {int(round(pred))} meals "
                        f"to be left over (likely between {int(low)} and {int(high)}). Listing {recommended} is a cautious amount: "
                        f"on past test days at least that many were left about 3 times in 4."),
        "data_basis": {"history_days_used": n_hist, "cold_start": n_hist < 7, "weather_source": "open-meteo" if weather and weather.get("temp_c") is not None else "unavailable (treated as missing)",
                       "model": meta.get("selected_model"), "model_version": common.active_version("surplus"), "trained_on": data_basis(meta),
                       "typical_error_meals": meta["test_metrics"]["mae"]},
        "disclaimer": ("The model was trained on SYNTHETIC data until enough real records are collected; treat this as a guide, not a guarantee."
                       if data_basis(meta) == "synthetic" else "Estimate based on recorded data; actual leftovers will vary."),
    }


# ----------------------------------------------------------------------------------------------- demand
def predict_demand(*, location_id: str, categories: list[str] | None, start: date, days: int,
                   history: list[dict], weather_by_date: dict[date, dict]) -> dict:
    model, meta = _load("demand")
    cat_means: dict = meta.get("category_means") or {}
    cats = categories or sorted({h["food_category"] for h in history} or set(cat_means))
    have = {c: sorted([h for h in history if h["food_category"] == c and h["date"] < start], key=lambda h: h["date"]) for c in cats}
    cold = [c for c in cats if len(have[c]) < 7]

    def frame_rows(c):
        if c in cold:    # no usable history: typical level for that category, clearly flagged
            m = float(cat_means.get(c, meta.get("target_mean", 10)))
            return [{"date": start - timedelta(days=k), "requested_servings": m, "fulfilled_servings": m * 0.7, "donated_servings": m * 0.8} for k in range(35, 0, -1)]
        return [{"date": h["date"], "requested_servings": h["requested_servings"], "fulfilled_servings": h.get("fulfilled_servings"),
                 "donated_servings": h.get("donated_servings")} for h in have[c][-60:]]

    series = {c: frame_rows(c) for c in cats}
    q80 = meta["interval"]["abs_residual_quantiles_validation"]["q80"]
    horizon = []
    for k in range(days):
        d = start + timedelta(days=k)
        w = weather_by_date.get(d, {})
        for c in cats:
            series[c].append({"date": d, "requested_servings": np.nan, "fulfilled_servings": np.nan, "donated_servings": np.nan})
        df = pd.DataFrame([{"location_id": location_id, "food_category": c, **r, "temp_c": w.get("temp_c"), "rainfall_mm": w.get("rainfall_mm")}
                           for c in cats for r in series[c]])
        f = F.build_demand(df, with_target=False)
        today_rows = f[f["date"] == pd.Timestamp(d)]
        preds = model.predict(today_rows[meta["num_features"] + meta["cat_features"]])
        by_cat = {}
        for (_, r), p in zip(today_rows.iterrows(), preds):
            p = max(0.0, float(p)); by_cat[r["food_category"]] = round(p, 1)
            series[r["food_category"]][-1]["requested_servings"] = p        # feeds tomorrow's lags (recursive forecast)
        horizon.append({"date": d.isoformat(), "total_servings": round(sum(by_cat.values()), 1), "by_category": by_cat})

    totals = {c: round(sum(h["by_category"].get(c, 0) for h in horizon), 1) for c in cats}
    recent = [h for c in cats for h in have[c][-7:]]
    trend = None
    if recent and not cold:
        last7 = sum(h["requested_servings"] for h in recent) / 7
        nxt = sum(h["total_servings"] for h in horizon) / len(horizon)
        change = (nxt - last7) / max(last7, 1)
        trend = {"direction": "rising" if change > 0.10 else "falling" if change < -0.10 else "steady", "change_pct": round(100 * change, 1)}
    return {
        "location": location_id, "start_date": start.isoformat(), "days": days, "horizon": horizon,
        "most_requested_categories": [{"category": c, "servings": v} for c, v in sorted(totals.items(), key=lambda kv: -kv[1])],
        "total_servings_expected": round(sum(totals.values()), 1), "trend_vs_last_week": trend,
        "per_category_day_interval_80": f"±{q80:.1f} servings",
        "data_basis": {"cold_start_categories": cold, "history_rows_used": sum(len(have[c]) for c in cats), "model": meta.get("selected_model"),
                       "model_version": common.active_version("demand"), "trained_on": data_basis(meta),
                       "beats_simple_baseline": meta.get("beats_baseline"), "forecast_method": "recursive (each day feeds the next)"},
        "disclaimer": ("Cold-start categories use typical levels from synthetic training data. " if cold else "")
                      + ("The model was trained on SYNTHETIC data and is not clearly better than a simple weekday average yet." if data_basis(meta) == "synthetic" else ""),
    }


# ----------------------------------------------------------------------------------------------- waste risk
def predict_waste_risk(inputs: dict) -> dict:
    """Rule-based score is the product's answer. A trained classifier is shown alongside only if one was activated
    (it requires enough real, outcome-labelled listings)."""
    out = waste_risk_rules.score(inputs)
    version = common.active_version("waste_risk")
    if version:
        try:
            model, meta = _load("waste_risk")
            row = F.add_risk_derived(pd.DataFrame([inputs]))
            proba = model.predict_proba(row[meta["num_features"] + meta["cat_features"]])[0]
            out["trained_model"] = {"label": str(model.classes_[int(np.argmax(proba))]), "probabilities": {str(c): round(float(p), 3) for c, p in zip(model.classes_, proba)},
                                    "version": version, "trained_on": data_basis(meta)}
        except DomainError:
            out["trained_model"] = None
    return out
