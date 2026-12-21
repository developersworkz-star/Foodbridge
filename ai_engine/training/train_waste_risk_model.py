"""Waste-risk CLASSIFIER experiment (low / medium / high chance that listed food goes unclaimed before expiry).

    python -m ai_engine.training.train_waste_risk_model [--csv PATH]

IMPORTANT: production uses the transparent rule-based score (models/waste_risk_rules.py). This classifier is only
saved as an EXPERIMENT. It is not activated unless it was trained on enough real, outcome-labelled listings.
"""
import argparse
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from ai_engine.config import DATASETS, RISK_LABELS, SEED
from ai_engine.features import RISK_CAT, RISK_NUM, add_risk_derived
from ai_engine.models import waste_risk_rules
from ai_engine.preprocessing.clean import clean_risk
from ai_engine.training.common import (clf_metrics, env_versions, md_table, save_version, sha256, three_way_time_split, write_report)
from ai_engine.training.regression import make_preprocessor

NAME = "waste_risk"
MIN_REAL_ROWS_FOR_PRODUCTION = 500


def rule_labels(df: pd.DataFrame) -> np.ndarray:
    return np.array([waste_risk_rules.score(r)["label"] for r in df.to_dict("records")])


def main(csv=None, quiet: bool = False) -> dict:
    log = (lambda *a: None) if quiet else print
    path = csv or DATASETS / "food_waste_risk_dataset.csv"
    raw = pd.read_csv(path)
    is_synth = bool(raw["is_synthetic"].all()) if "is_synthetic" in raw else False
    clean, clean_report = clean_risk(raw)
    log("cleaning:", clean_report)
    df = add_risk_derived(clean).rename(columns={"listed_at": "date"})
    cols = RISK_NUM + RISK_CAT
    train, val, test, (c1, c2) = three_way_time_split(df)
    trainval = pd.concat([train, val])
    log(f"split rows: train {len(train):,} | validation {len(val):,} | test {len(test):,}")

    dist = {s: float(df["risk_label"].value_counts(normalize=True).round(3).get(s, 0.0)) for s in RISK_LABELS}
    table = [
        {"model": "always_predict_majority_class", "kind": "baseline",
         "val": clf_metrics(val["risk_label"], np.full(len(val), train["risk_label"].mode()[0]), RISK_LABELS),
         "test": clf_metrics(test["risk_label"], np.full(len(test), trainval["risk_label"].mode()[0]), RISK_LABELS)},
        {"model": "rule_based_score (production)", "kind": "baseline",
         "val": clf_metrics(val["risk_label"], rule_labels(val), RISK_LABELS), "test": clf_metrics(test["risk_label"], rule_labels(test), RISK_LABELS)},
    ]
    def pipe(model, scale=False):
        return Pipeline([("prep", make_preprocessor(RISK_NUM, RISK_CAT, scale)), ("model", model)])
    cand = {
        "logistic_regression": pipe(LogisticRegression(max_iter=1000), scale=True),
        "random_forest": pipe(RandomForestClassifier(n_estimators=150, min_samples_leaf=3, n_jobs=-1, random_state=SEED)),
        "gradient_boosting": pipe(GradientBoostingClassifier(n_estimators=150, max_depth=3, learning_rate=0.08, random_state=SEED)),
    }
    for name, p in cand.items():
        log(f"  fitting {name} ...")
        fitted = clone(p).fit(train[cols], train["risk_label"])
        table.append({"model": name, "kind": "model", "val": clf_metrics(val["risk_label"], fitted.predict(val[cols]), RISK_LABELS)})
    best = max((r for r in table if r["kind"] == "model"), key=lambda r: r["val"]["f1_macro"])["model"]   # chosen on validation only
    finals = {}
    for r in table:
        if r["kind"] == "model":
            finals[r["model"]] = clone(cand[r["model"]]).fit(trainval[cols], trainval["risk_label"])
            r["test"] = clf_metrics(test["risk_label"], finals[r["model"]].predict(test[cols]), RISK_LABELS)
    final, best_row = finals[best], next(r for r in table if r["model"] == best)
    rule_row = next(r for r in table if r["model"].startswith("rule_based"))
    log(f"selected on validation macro-F1: {best}")

    real_rows = 0 if is_synth else len(df)
    eligible = (not is_synth) and real_rows >= MIN_REAL_ROWS_FOR_PRODUCTION
    metadata = {
        "task": "classification", "labels": RISK_LABELS, "num_features": RISK_NUM, "cat_features": RISK_CAT,
        "selected_model": best, "test_metrics": {k: best_row["test"][k] for k in ("accuracy", "precision_macro", "recall_macro", "f1_macro", "n")},
        "rule_based_test_f1_macro": rule_row["test"]["f1_macro"],
        "trained_on": {"dataset": str(path.name if hasattr(path, "name") else path), "dataset_sha256_16": sha256(path), "rows": len(df),
                       "is_synthetic": is_synth, "real_rows": real_rows},
        "eligible_for_production": eligible,
        "evaluation_note": ("SYNTHETIC-DATA EXPERIMENT. Not used in production: the live risk score is the rule-based one. "
                            f"A trained model needs at least {MIN_REAL_ROWS_FOR_PRODUCTION} real outcome-labelled listings.") if not eligible else "Trained on real outcomes.",
    }
    version = save_version(NAME, final, metadata, activate=eligible)
    log(f"saved {NAME} {version} (active={eligible})")

    report = {"model": NAME, "version": version, "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "dataset": metadata["trained_on"], "cleaning": clean_report, "environment": env_versions(), "class_balance": dist,
              "selected_model": best, "comparison": table, "test_metrics": best_row["test"], "eligible_for_production": eligible,
              "split": {"train_rows": len(train), "val_rows": len(val), "test_rows": len(test), "validation_starts": str(c1.date()), "test_starts": str(c2.date())}}
    write_report(NAME, report, to_markdown(report, is_synth))
    return report


def to_markdown(r: dict, synthetic: bool) -> str:
    rows = [{"model": c["model"], "type": c["kind"], "val F1 (macro)": c["val"]["f1_macro"], "test accuracy": c["test"]["accuracy"],
             "test precision": c["test"]["precision_macro"], "test recall": c["test"]["recall_macro"], "test F1 (macro)": c["test"]["f1_macro"]} for c in r["comparison"]]
    t = r["test_metrics"]
    md = f"# Waste-risk report ({r['version']})\n\n"
    if synthetic:
        md += ("> **Synthetic-data experiment.** Labels come from the generator's own claim-probability formula, so these scores show whether the "
               "pipeline can recover that relationship, not how well real food waste can be predicted. **The live product uses the rule-based score, "
               "not this classifier.**\n\n")
    md += f"Class balance (all rows): {r['class_balance']}.\n\nSelected on validation macro-F1: **{r['selected_model']}** (test accuracy {t['accuracy']}, macro precision {t['precision_macro']}, macro recall {t['recall_macro']}, macro F1 {t['f1_macro']}).\n\n"
    md += "## Comparison (chronological split)\n\n" + md_table(rows, list(rows[0]))
    cm = t["confusion_matrix"]
    md += "\n## Confusion matrix on the test period (rows = actual, columns = predicted)\n\n"
    md += md_table([{"actual \\ predicted": a, **{p: cm["rows_are_actual"][i][j] for j, p in enumerate(cm["labels"])}} for i, a in enumerate(cm["labels"])], ["actual \\ predicted"] + cm["labels"])
    md += "\n## Per-class (test)\n\n" + md_table([{"class": k, **v} for k, v in t["per_class"].items()], ["class", "precision", "recall", "f1", "support"])
    md += f"\nProduction eligibility: **{'yes' if r['eligible_for_production'] else 'no'}**.\n"
    return md


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv")
    main(ap.parse_args().csv)
