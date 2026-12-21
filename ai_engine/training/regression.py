"""Reusable regression experiment: baselines vs Ridge / RandomForest / GradientBoosting.

Protocol (so reported numbers are honest):
  1. chronological split 60% train / 20% validation / 20% test by date;
  2. the model is CHOSEN on validation MAE only, never on the test set;
  3. every candidate is then refit on train+validation and scored once on the untouched test period;
  4. a second test holds out whole restaurants/locations the model never saw (group split);
  5. prediction intervals come from validation residuals and their coverage is verified on test.
"""
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from ai_engine.config import SEED
from ai_engine.training.common import reg_metrics, three_way_time_split


def make_preprocessor(num: list[str], cat: list[str], scale: bool) -> ColumnTransformer:
    num_steps = [("impute", SimpleImputer(strategy="median", keep_empty_features=True))] + ([("scale", StandardScaler())] if scale else [])
    return ColumnTransformer([
        ("num", Pipeline(num_steps), num),
        ("cat", Pipeline([("impute", SimpleImputer(strategy="constant", fill_value="unknown")),
                          ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False))]), cat),
    ])


def candidates(num: list[str], cat: list[str]) -> dict[str, Pipeline]:
    def pipe(model, scale=False):
        return Pipeline([("prep", make_preprocessor(num, cat, scale)), ("model", model)])
    return {
        "ridge": pipe(Ridge(alpha=1.0), scale=True),
        "random_forest": pipe(RandomForestRegressor(n_estimators=120, min_samples_leaf=5, max_features=0.6, n_jobs=-1, random_state=SEED)),
        "gradient_boosting": pipe(GradientBoostingRegressor(n_estimators=150, max_depth=3, learning_rate=0.08, subsample=0.8, random_state=SEED)),
    }


def top_importances(pipe: Pipeline, k: int = 10) -> list[dict]:
    model = pipe.named_steps["model"]
    if not hasattr(model, "feature_importances_"):
        return []
    names = pipe.named_steps["prep"].get_feature_names_out()
    order = np.argsort(model.feature_importances_)[::-1][:k]
    return [{"feature": str(names[i]).split("__", 1)[-1], "importance": round(float(model.feature_importances_[i]), 4)} for i in order]


def run_experiment(frame: pd.DataFrame, *, target: str, num: list[str], cat: list[str], group_col: str,
                   baselines: dict, seed: int = SEED, log=print) -> dict:
    cols = num + cat
    train, val, test, (c1, c2) = three_way_time_split(frame)
    trainval = pd.concat([train, val])
    log(f"split rows: train {len(train):,} | validation {len(val):,} | test {len(test):,}  (val starts {c1.date()}, test starts {c2.date()})")

    table = []
    for name, fn in baselines.items():
        table.append({"model": name, "kind": "baseline", "val": reg_metrics(val[target], fn(train, val)),
                      "test": reg_metrics(test[target], fn(trainval, test))})

    cand = candidates(num, cat)
    fitted_on_train = {}
    for name, pipe in cand.items():
        log(f"  fitting {name} on train ...")
        p = clone(pipe).fit(train[cols], train[target])
        fitted_on_train[name] = p
        table.append({"model": name, "kind": "model", "val": reg_metrics(val[target], p.predict(val[cols]))})

    best = min((r for r in table if r["kind"] == "model"), key=lambda r: r["val"]["mae"])["model"]   # chosen on VALIDATION only
    log(f"selected on validation MAE: {best}")

    finals = {}
    for r in table:
        if r["kind"] != "model":
            continue
        log(f"  refitting {r['model']} on train+validation for the test score ...")
        finals[r["model"]] = clone(cand[r["model"]]).fit(trainval[cols], trainval[target])
        r["test"] = reg_metrics(test[target], finals[r["model"]].predict(test[cols]))
    final = finals[best]
    pred_test = final.predict(test[cols])

    # ---- prediction interval from validation residuals, coverage verified on test
    res = np.abs(val[target].to_numpy() - fitted_on_train[best].predict(val[cols]))
    q = {f"q{int(p * 100)}": round(float(np.quantile(res, p)), 3) for p in (0.5, 0.8, 0.9)}
    coverage80 = float(np.mean(np.abs(test[target].to_numpy() - pred_test) <= q["q80"]))
    # "recommended quantity" = prediction - q50. It is only a fair claim ("at least this much ~75% of the time") if verified:
    share_at_least_lower = float(np.mean(test[target].to_numpy() >= pred_test - q["q50"]))

    # ---- unseen-group test
    groups = np.array(sorted(frame[group_col].unique()))
    rng = np.random.default_rng(seed)
    held = set(rng.choice(groups, max(1, int(round(len(groups) * 0.2))), replace=False))
    tv_other = trainval[~trainval[group_col].isin(held)]
    test_held = test[test[group_col].isin(held)]
    log(f"unseen-group test: holding out {len(held)} of {len(groups)} groups ...")
    grp_model = clone(cand[best]).fit(tv_other[cols], tv_other[target])
    group_test = {
        "held_out_groups": sorted(map(str, held)),
        "unseen_groups": reg_metrics(test_held[target], grp_model.predict(test_held[cols])),
        "same_rows_if_groups_were_seen": reg_metrics(test_held[target], final.predict(test_held[cols])),
        "baseline_on_same_rows": {n: reg_metrics(test_held[target], fn(trainval, test_held)) for n, fn in baselines.items()},
    }

    base_best = min((r for r in table if r["kind"] == "baseline"), key=lambda r: r["test"]["mae"])
    best_row = next(r for r in table if r["model"] == best)
    improvement = round(100 * (1 - best_row["test"]["mae"] / base_best["test"]["mae"]), 1)
    return {
        "selected_model": best, "final_pipeline": final, "comparison": table,
        "test_metrics": best_row["test"], "best_baseline": base_best["model"],
        "improvement_over_best_baseline_pct": improvement,
        "interval": {"abs_residual_quantiles_validation": q, "nominal_coverage": 0.8, "empirical_coverage_on_test": round(coverage80, 3),
                     "share_of_test_days_at_or_above_prediction_minus_q50": round(share_at_least_lower, 3)},
        "unseen_group_test": group_test, "feature_importances": top_importances(final),
        "split": {"train_rows": len(train), "val_rows": len(val), "test_rows": len(test),
                  "validation_starts": str(c1.date()), "test_starts": str(c2.date())},
        "target_mean_train": round(float(trainval[target].mean()), 3),
    }
