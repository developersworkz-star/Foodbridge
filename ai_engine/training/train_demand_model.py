"""Train the food DEMAND forecasting model (requested servings per location, category and day).

    python -m ai_engine.training.train_demand_model [--csv PATH] [--no-activate]

Inputs known before the day: location, food category, weekday/month, weather, and the PAST requests/donations
of that location+category. Predicts requested servings for the day.
"""
import argparse
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from ai_engine.config import DATASETS
from ai_engine.features import DEMAND_CAT, DEMAND_NUM, DEMAND_TARGET, build_demand
from ai_engine.preprocessing.clean import clean_demand
from ai_engine.training import regression
from ai_engine.training.common import env_versions, regression_markdown, save_version, sha256, write_report

NAME = "demand"


def baselines() -> dict:
    def global_mean(train, df):
        return np.full(len(df), train[DEMAND_TARGET].mean())

    def loc_cat_dow_mean(train, df):
        g = train.groupby(["location_id", "food_category", "dow"])[DEMAND_TARGET].mean()
        lc = train.groupby(["location_id", "food_category"])[DEMAND_TARGET].mean()
        key = pd.MultiIndex.from_arrays([df["location_id"], df["food_category"], df["dow"]])
        out = pd.Series(g.reindex(key).to_numpy(), index=df.index)
        keylc = pd.MultiIndex.from_arrays([df["location_id"], df["food_category"]])
        out = out.fillna(pd.Series(lc.reindex(keylc).to_numpy(), index=df.index)).fillna(train[DEMAND_TARGET].mean())
        return out.to_numpy()

    def seasonal_naive_lag7(train, df):
        return df["req_lag7"].fillna(df["req_roll7"]).fillna(train[DEMAND_TARGET].mean()).to_numpy()

    return {"global_mean": global_mean, "location_category_weekday_mean": loc_cat_dow_mean, "same_weekday_last_week": seasonal_naive_lag7}


def main(csv=None, activate: bool = True, quiet: bool = False) -> dict:
    log = (lambda *a: None) if quiet else print
    path = csv or DATASETS / "food_demand_dataset.csv"
    raw = pd.read_csv(path)
    is_synth = bool(raw["is_synthetic"].all()) if "is_synthetic" in raw else False
    clean, clean_report = clean_demand(raw)
    log("cleaning:", clean_report)
    frame = build_demand(clean)
    log(f"feature rows: {len(frame):,} from {frame['location_id'].nunique()} locations x {frame['food_category'].nunique()} categories")

    exp = regression.run_experiment(frame, target=DEMAND_TARGET, num=DEMAND_NUM, cat=DEMAND_CAT, group_col="location_id",
                                    baselines=baselines(), log=log)
    # cold-start defaults for locations with no recorded history (clearly flagged at inference time)
    cat_means = frame.groupby("food_category")[DEMAND_TARGET].mean().round(3).to_dict()
    metadata = {
        "task": "regression", "target": DEMAND_TARGET, "unit": "servings/day",
        "num_features": DEMAND_NUM, "cat_features": DEMAND_CAT,
        "selected_model": exp["selected_model"], "test_metrics": exp["test_metrics"], "interval": exp["interval"],
        "target_mean": exp["target_mean_train"], "category_means": cat_means,
        "improvement_over_best_baseline_pct": exp["improvement_over_best_baseline_pct"], "beats_baseline": exp["improvement_over_best_baseline_pct"] >= 2,
        "trained_on": {"dataset": str(path.name if hasattr(path, "name") else path), "dataset_sha256_16": sha256(path), "rows": len(frame),
                       "is_synthetic": is_synth, "real_rows": 0 if is_synth else len(frame)},
        "evaluation_note": ("SYNTHETIC-DATA EXPERIMENT: scores reflect the generator's assumptions, not real demand."
                            if is_synth else "Trained on recorded request data."),
    }
    version = save_version(NAME, exp["final_pipeline"], metadata, activate)
    log(f"saved {NAME} {version} (active={activate})")
    report = {"model": NAME, "version": version, "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "dataset": metadata["trained_on"], "cleaning": clean_report, "environment": env_versions(),
              **{k: v for k, v in exp.items() if k != "final_pipeline"}}
    md = regression_markdown(report, is_synth, title="Demand model report", unit="servings/day", group_word="location", target_desc="daily requests per location and category")
    write_report(NAME, report, md)
    return report


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv")
    ap.add_argument("--no-activate", action="store_true")
    a = ap.parse_args()
    main(a.csv, not a.no_activate)
