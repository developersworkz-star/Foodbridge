"""Shared training utilities: splits, metrics, model registry (versioned, with an `active` pointer), reports."""
import hashlib
import json
import platform
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.metrics import (accuracy_score, confusion_matrix, mean_absolute_error, mean_squared_error,
                             precision_recall_fscore_support, r2_score)

from ai_engine.config import EVALUATION, SAVED


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


def env_versions() -> dict:
    return {"python": platform.python_version(), "scikit_learn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__}


# ------------------------------------------------------------------------------------------------ splits
def time_cutoffs(dates: pd.Series, fracs=(0.6, 0.8)) -> tuple[pd.Timestamp, pd.Timestamp]:
    """Chronological train / validation / test boundaries by unique date (never random for time-dependent data)."""
    u = np.sort(pd.to_datetime(dates).dt.normalize().drop_duplicates().to_numpy())   # plain ndarray: identical on pandas 2 and 3
    return pd.Timestamp(u[int(len(u) * fracs[0])]), pd.Timestamp(u[int(len(u) * fracs[1])])


def three_way_time_split(df: pd.DataFrame, date_col: str = "date"):
    c1, c2 = time_cutoffs(df[date_col])
    d = pd.to_datetime(df[date_col])
    return df[d < c1], df[(d >= c1) & (d < c2)], df[d >= c2], (c1, c2)


# ------------------------------------------------------------------------------------------------ metrics
def reg_metrics(y, p) -> dict:
    y, p = np.asarray(y, float), np.asarray(p, float)
    return {"mae": round(float(mean_absolute_error(y, p)), 3), "rmse": round(float(np.sqrt(mean_squared_error(y, p))), 3),
            "r2": round(float(r2_score(y, p)), 4), "n": int(len(y))}


def clf_metrics(y, p, labels: list[str]) -> dict:
    pr, rc, f1, sup = precision_recall_fscore_support(y, p, labels=labels, zero_division=0)
    mp, mr, mf, _ = precision_recall_fscore_support(y, p, labels=labels, average="macro", zero_division=0)
    return {
        "accuracy": round(float(accuracy_score(y, p)), 4), "precision_macro": round(float(mp), 4),
        "recall_macro": round(float(mr), 4), "f1_macro": round(float(mf), 4), "n": int(len(y)),
        "per_class": {l: {"precision": round(float(pr[i]), 4), "recall": round(float(rc[i]), 4), "f1": round(float(f1[i]), 4), "support": int(sup[i])} for i, l in enumerate(labels)},
        "confusion_matrix": {"labels": labels, "rows_are_actual": confusion_matrix(y, p, labels=labels).tolist()},
    }


# ------------------------------------------------------------------------------------------------ registry
def model_dir(name: str) -> Path:
    return SAVED / name


def next_version(name: str) -> str:
    d = model_dir(name)
    n = max([int(p.name[1:]) for p in d.glob("v[0-9]*")] or [0]) + 1 if d.exists() else 1
    return f"v{n:04d}"


def save_version(name: str, model, metadata: dict, activate: bool) -> str:
    version = next_version(name)
    vdir = model_dir(name) / version
    vdir.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, vdir / "model.joblib", compress=3)
    meta = {**metadata, "name": name, "version": version, "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "environment": env_versions()}
    (vdir / "metadata.json").write_text(json.dumps(meta, indent=2, default=str))
    if activate:
        set_active(name, version)
    return version


def set_active(name: str, version: str) -> None:
    (model_dir(name) / "active.json").write_text(json.dumps({"version": version, "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}))


def active_version(name: str) -> str | None:
    p = model_dir(name) / "active.json"
    return json.loads(p.read_text())["version"] if p.exists() else None


def load_metadata(name: str, version: str | None = None) -> dict | None:
    version = version or active_version(name)
    p = model_dir(name) / version / "metadata.json" if version else None
    return json.loads(p.read_text()) if p and p.exists() else None


def load_model(name: str, version: str | None = None):
    version = version or active_version(name)
    return joblib.load(model_dir(name) / version / "model.joblib")


def write_report(name: str, report: dict, markdown: str) -> None:
    EVALUATION.mkdir(parents=True, exist_ok=True)
    (EVALUATION / f"{name}_report.json").write_text(json.dumps(report, indent=2, default=str))
    (EVALUATION / f"{name}_report.md").write_text(markdown)


def md_table(rows: list[dict], cols: list[str]) -> str:
    head = "| " + " | ".join(cols) + " |\n|" + "---|" * len(cols) + "\n"
    return head + "\n".join("| " + " | ".join(str(r.get(c, "")) for c in cols) + " |" for r in rows) + "\n"


def regression_markdown(r: dict, synthetic: bool, *, title: str, unit: str, group_word: str, target_desc: str) -> str:
    rows = [{"model": c["model"], "type": c["kind"], "validation MAE": c["val"]["mae"], "test MAE": c["test"]["mae"],
             "test RMSE": c["test"]["rmse"], "test R²": c["test"]["r2"]} for c in r["comparison"]]
    g, i, imp = r["unseen_group_test"], r["interval"], r["improvement_over_best_baseline_pct"]
    if imp >= 2:
        verdict = f"{imp}% lower MAE than the best simple baseline (`{r['best_baseline']}`)."
    elif imp > -2:
        verdict = f"**no meaningful improvement** over the best simple baseline (`{r['best_baseline']}`; difference {imp}%). A simple average does about as well on this data."
    else:
        verdict = f"**worse** than the best simple baseline (`{r['best_baseline']}`) by {abs(imp)}%."
    md = f"# {title} ({r['version']})\n\n"
    if synthetic:
        md += ("> **Synthetic-data experiment.** Every training row is synthetic. These numbers measure how well the pipeline recovers the "
               "generator's assumptions, not real-world performance.\n\n")
    md += (f"Selected on validation MAE: **{r['selected_model']}**. Test MAE {r['test_metrics']['mae']} {unit} (RMSE {r['test_metrics']['rmse']}, "
           f"R² {r['test_metrics']['r2']}); {verdict} Average {target_desc} in the training data: {r['target_mean_train']} {unit}.\n\n")
    md += "## Model comparison (chronological split; the test period is never used for selection)\n\n" + md_table(rows, list(rows[0]))
    md += f"\n## Unseen {group_word}s\n\nHeld out: {', '.join(g['held_out_groups'])}\n\n"
    md += md_table([{"scenario": f"model never saw these {group_word}s", **{k: g['unseen_groups'][k] for k in ('mae', 'rmse', 'r2', 'n')}},
                    {"scenario": f"same rows, {group_word}s were in training", **{k: g['same_rows_if_groups_were_seen'][k] for k in ('mae', 'rmse', 'r2', 'n')}}],
                   ["scenario", "mae", "rmse", "r2", "n"])
    md += (f"\n## Uncertainty\n\n80% interval half-width from validation residuals: ±{i['abs_residual_quantiles_validation']['q80']} {unit}. "
           f"Empirical coverage on the test period: {i['empirical_coverage_on_test']} (target 0.80). "
           f"The cautious 'recommended quantity' (prediction minus the median error) was met or exceeded on {i['share_of_test_days_at_or_above_prediction_minus_q50']} of test days (target about 0.75).\n")
    md += "\n## Top features\n\n" + md_table(r["feature_importances"], ["feature", "importance"])
    md += "\n## Data cleaning\n\n```\n" + "\n".join(f"{k}: {v}" for k, v in r["cleaning"].items()) + "\n```\n"
    return md
