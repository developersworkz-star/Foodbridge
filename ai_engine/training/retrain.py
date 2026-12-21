"""Gated retraining on REAL data collected through the platform.

    python -m ai_engine.training.retrain --model surplus            # reads Firestore
    python -m ai_engine.training.retrain --model demand --dry-run   # decide, don't save
    python -m ai_engine.training.retrain --model surplus --force    # skip the "enough new rows" gate

Rules (never retrain on every listing):
  1. enough NEW validated real rows since the active model was trained (config.MIN_NEW_REAL_ROWS);
  2. a chronological hold-out of REAL data large enough to judge (config.MIN_REAL_HOLDOUT_ROWS);
  3. the candidate must beat the ACTIVE model on that same real hold-out by PROMOTE_IF_BETTER_BY, otherwise the
     active model stays. The candidate is still saved (inactive) so every run is auditable.
"""
import argparse
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sklearn.base import clone

from ai_engine.config import DATASETS, MIN_NEW_REAL_ROWS, MIN_REAL_HOLDOUT_ROWS, PROMOTE_IF_BETTER_BY
from ai_engine.features import (DEMAND_CAT, DEMAND_NUM, DEMAND_TARGET, SURPLUS_CAT, SURPLUS_NUM, SURPLUS_TARGET,
                                build_demand, build_surplus)
from ai_engine.preprocessing.clean import clean_demand, clean_surplus
from ai_engine.training import common, regression

def aggregate_demand(raw: pd.DataFrame) -> pd.DataFrame:
    """demand_history holds one row per request; the model works on daily totals per location and category."""
    if raw.empty or "requested_servings" not in raw:
        return raw
    raw = raw.dropna(subset=["location_id", "food_category", "date"]).copy()
    raw["fulfilled_servings"] = raw.get("fulfilled_servings", 0)
    g = raw.groupby(["location_id", "food_category", "date"], as_index=False).agg(
        requested_servings=("requested_servings", "sum"), fulfilled_servings=("fulfilled_servings", "sum"))
    g["donated_servings"] = np.nan   # supply isn't recorded per day yet
    return g


SPECS = {
    "surplus": dict(collection="restaurant_history", csv="restaurant_surplus_dataset.csv", clean=clean_surplus, build=build_surplus,
                    target=SURPLUS_TARGET, num=SURPLUS_NUM, cat=SURPLUS_CAT),
    "demand": dict(collection="demand_history", csv="food_demand_dataset.csv", clean=clean_demand, build=build_demand, prep=aggregate_demand,
                   target=DEMAND_TARGET, num=DEMAND_NUM, cat=DEMAND_CAT),
}


def decide(*, new_rows: int, min_new: int, holdout_rows: int, min_holdout: int,
           candidate_error: float | None, active_error: float | None, margin: float, force: bool = False) -> dict:
    """Pure decision logic (unit-tested). Lower error is better."""
    if new_rows < min_new and not force:
        return {"action": "skip", "reason": f"only {new_rows} new validated real rows (need {min_new}); nothing retrained"}
    if holdout_rows < min_holdout:
        return {"action": "keep_active", "reason": f"real hold-out has {holdout_rows} rows (need {min_holdout}) so a fair comparison isn't possible yet"}
    if candidate_error is None:
        return {"action": "keep_active", "reason": "candidate could not be evaluated"}
    if active_error is None:
        return {"action": "promote", "reason": "no active model to compare with"}
    if candidate_error <= active_error * (1 - margin):
        return {"action": "promote", "reason": f"candidate error {candidate_error:.3f} beats active {active_error:.3f} by at least {margin:.0%}"}
    return {"action": "keep_active", "reason": f"candidate error {candidate_error:.3f} is not at least {margin:.0%} better than active {active_error:.3f}"}


def run(model: str, *, real_csv: str | None = None, force: bool = False, dry_run: bool = False, log=print) -> dict:
    spec = SPECS[model]
    raw = pd.read_csv(real_csv) if real_csv else None
    if raw is None:
        from ai_engine.firestore_io import fetch_real
        raw = fetch_real(spec["collection"])
    if raw.empty:
        out = {"action": "skip", "reason": "no validated real rows recorded yet"}
        log(out["reason"]); return out

    raw = spec.get("prep", lambda x: x)(raw)
    real_clean, rep = spec["clean"](raw)
    real_frame = spec["build"](real_clean)
    active_meta = common.load_metadata(model)
    last_real = int((active_meta or {}).get("trained_on", {}).get("real_rows", 0))
    new_rows = len(real_frame) - last_real
    log(f"real rows: {len(real_frame):,} (new since active model: {new_rows:,})")

    cols = spec["num"] + spec["cat"]
    target = spec["target"]
    real_frame = real_frame.sort_values("date").reset_index(drop=True)
    cut = real_frame["date"].quantile(0.8)
    real_train, real_hold = real_frame[real_frame["date"] < cut], real_frame[real_frame["date"] >= cut]

    cand_err = act_err = None
    cand_model = None
    if len(real_hold) >= MIN_REAL_HOLDOUT_ROWS:
        synth = spec["build"](spec["clean"](pd.read_csv(DATASETS / spec["csv"]))[0])   # synthetic base keeps the model stable while real data is small
        train = pd.concat([synth, real_train], ignore_index=True)
        family = (active_meta or {}).get("selected_model", "gradient_boosting")
        cand_model = clone(regression.candidates(spec["num"], spec["cat"])[family]).fit(train[cols], train[target])
        cand_err = common.reg_metrics(real_hold[target], cand_model.predict(real_hold[cols]))["mae"]
        if active_meta:
            act_err = common.reg_metrics(real_hold[target], common.load_model(model).predict(real_hold[cols]))["mae"]

    decision = decide(new_rows=new_rows, min_new=MIN_NEW_REAL_ROWS[model], holdout_rows=len(real_hold), min_holdout=MIN_REAL_HOLDOUT_ROWS,
                      candidate_error=cand_err, active_error=act_err, margin=PROMOTE_IF_BETTER_BY, force=force)
    result = {**decision, "model": model, "real_rows": len(real_frame), "new_rows": new_rows, "real_holdout_rows": len(real_hold),
              "candidate_mae_real_holdout": cand_err, "active_mae_real_holdout": act_err,
              "ran_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    log(f"decision: {decision['action']}: {decision['reason']}")

    if cand_model is not None and not dry_run:
        meta = {"task": "regression", "target": target, "num_features": spec["num"], "cat_features": spec["cat"],
                "selected_model": (active_meta or {}).get("selected_model", "gradient_boosting"),
                "test_metrics": {"mae_on_real_holdout": cand_err}, "interval": (active_meta or {}).get("interval"),
                "target_mean": float(real_frame[target].mean()), "category_means": (active_meta or {}).get("category_means"),
                "trained_on": {"dataset": "synthetic base + validated real records", "rows": len(train), "real_rows": len(real_frame),
                               "is_synthetic": False, "mixed": True, "cleaning": rep},
                "retrain_decision": decision, "evaluation_note": "Candidate scored on a chronological REAL hold-out."}
        result["version"] = common.save_version(model, cand_model, meta, activate=decision["action"] == "promote")
        log(f"saved {model} {result['version']} (active={decision['action'] == 'promote'})")
    if not dry_run and not real_csv:
        try:
            from ai_engine.firestore_io import write_training_metadata
            write_training_metadata(result)
        except Exception as e:   # auditing must never break training
            log(f"(could not write model_training_metadata: {e})")
    return result


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", choices=list(SPECS), required=True)
    ap.add_argument("--real-csv", help="TEST ONLY: use a CSV instead of Firestore to exercise the pipeline")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    run(a.model, real_csv=a.real_csv, force=a.force, dry_run=a.dry_run)
