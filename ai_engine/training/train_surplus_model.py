"""Train the restaurant SURPLUS model.

    python -m ai_engine.training.train_surplus_model [--csv PATH] [--no-activate]

Predicts surplus meals (prepared - sold) for a restaurant-day from information known BEFORE service:
meals prepared, restaurant type, food category, weekday/month, weather, and the restaurant's own PAST sales/surplus.
"""
import argparse
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from ai_engine.config import DATASETS
from ai_engine.features import SURPLUS_CAT, SURPLUS_NUM, SURPLUS_TARGET, build_surplus
from ai_engine.preprocessing.clean import clean_surplus
from ai_engine.training import regression
from ai_engine.training.common import env_versions, regression_markdown, save_version, sha256, write_report

NAME = "surplus"


def baselines() -> dict:
    def global_mean(train, df):
        return np.full(len(df), train[SURPLUS_TARGET].mean())

    def restaurant_dow_mean(train, df):
        g = train.groupby(["restaurant_id", "dow"])[SURPLUS_TARGET].mean()
        r = train.groupby("restaurant_id")[SURPLUS_TARGET].mean()
        key = pd.MultiIndex.from_arrays([df["restaurant_id"], df["dow"]])
        out = pd.Series(g.reindex(key).to_numpy(), index=df.index)
        out = out.fillna(df["restaurant_id"].map(r)).fillna(train[SURPLUS_TARGET].mean())
        return out.to_numpy()

    def seasonal_naive_lag7(train, df):
        return df["surplus_lag7"].fillna(df["surplus_roll7"]).fillna(train[SURPLUS_TARGET].mean()).to_numpy()

    return {"global_mean": global_mean, "restaurant_weekday_mean": restaurant_dow_mean, "same_weekday_last_week": seasonal_naive_lag7}


def main(csv=None, activate: bool = True, quiet: bool = False) -> dict:
    log = (lambda *a: None) if quiet else print
    path = csv or DATASETS / "restaurant_surplus_dataset.csv"
    raw = pd.read_csv(path)
    is_synth = bool(raw["is_synthetic"].all()) if "is_synthetic" in raw else False
    clean, clean_report = clean_surplus(raw)
    log("cleaning:", clean_report)
    frame = build_surplus(clean)
    log(f"feature rows: {len(frame):,} from {frame['restaurant_id'].nunique()} restaurants")

    exp = regression.run_experiment(frame, target=SURPLUS_TARGET, num=SURPLUS_NUM, cat=SURPLUS_CAT, group_col="restaurant_id",
                                    baselines=baselines(), log=log)
    metadata = {
        "task": "regression", "target": SURPLUS_TARGET, "unit": "meals",
        "num_features": SURPLUS_NUM, "cat_features": SURPLUS_CAT,
        "selected_model": exp["selected_model"], "test_metrics": exp["test_metrics"],
        "interval": exp["interval"], "target_mean": exp["target_mean_train"],
        "improvement_over_best_baseline_pct": exp["improvement_over_best_baseline_pct"], "beats_baseline": exp["improvement_over_best_baseline_pct"] >= 2,
        "trained_on": {"dataset": str(path.name if hasattr(path, "name") else path), "dataset_sha256_16": sha256(path), "rows": len(frame),
                       "is_synthetic": is_synth, "real_rows": 0 if is_synth else len(frame)},
        "evaluation_note": ("SYNTHETIC-DATA EXPERIMENT: scores show how well the pipeline recovers assumptions built into the generator, "
                            "not real restaurant performance.") if is_synth else "Trained on recorded restaurant data.",
    }
    version = save_version(NAME, exp["final_pipeline"], metadata, activate)
    log(f"saved {NAME} {version} (active={activate})")

    report = {"model": NAME, "version": version, "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "dataset": metadata["trained_on"], "cleaning": clean_report, "environment": env_versions(),
              **{k: v for k, v in exp.items() if k != "final_pipeline"}}
    write_report(NAME, report, regression_markdown(report, is_synth, title="Surplus model report", unit="meals", group_word="restaurant", target_desc="surplus per restaurant-day"))
    return report


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv")
    ap.add_argument("--no-activate", action="store_true")
    a = ap.parse_args()
    main(a.csv, not a.no_activate)
