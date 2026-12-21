"""Feature engineering shared by TRAINING and LIVE INFERENCE (so the two can never drift apart).

Leakage rules enforced here:
  * every lag/rolling feature is built from rows strictly BEFORE the row being predicted (shift(1) first);
  * the target of a row (its own surplus / requests) and same-day sold/leftover values are never inputs;
  * lags are computed on a gap-free daily calendar, so "7 days ago" really means 7 days ago.
"""
import numpy as np
import pandas as pd

# ----------------------------------------------------------------------------- surplus
SURPLUS_TARGET = "surplus_meals"
SURPLUS_NUM = [
    "meals_prepared", "dow", "month", "is_weekend", "temp_c", "rainfall_mm", "humidity_pct",
    "sold_lag1", "sold_lag7", "sold_roll7", "surplus_lag1", "surplus_lag7", "surplus_roll7",
    "prepared_roll7", "sell_through_roll7", "prep_vs_recent_sales", "days_of_history",
]
SURPLUS_CAT = ["restaurant_type", "food_category"]


def add_calendar(df: pd.DataFrame) -> pd.DataFrame:
    df["dow"] = df["date"].dt.dayofweek
    df["month"] = df["date"].dt.month
    df["is_weekend"] = (df["dow"] >= 5).astype(int)
    return df


def _roll(s: pd.Series, n: int, how: str = "mean", min_periods: int = 3) -> pd.Series:
    r = s.shift(1).rolling(n, min_periods=min_periods)
    return r.mean() if how == "mean" else r.sum()


def add_surplus_history(df: pd.DataFrame) -> pd.DataFrame:
    """df: restaurant_id, date, meals_prepared, meals_sold (NaN allowed on the row being predicted)."""
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    parts = []
    for rid, g in df.groupby("restaurant_id", sort=False):
        g = g.drop_duplicates("date").sort_values("date").set_index("date")
        f = g.reindex(pd.date_range(g.index.min(), g.index.max(), freq="D"))   # gap-free daily calendar
        sold, prep = f["meals_sold"], f["meals_prepared"]
        sur = prep - sold
        f["sold_lag1"], f["sold_lag7"] = sold.shift(1), sold.shift(7)
        f["sold_roll7"] = _roll(sold, 7)
        f["surplus_lag1"], f["surplus_lag7"] = sur.shift(1), sur.shift(7)
        f["surplus_roll7"] = _roll(sur, 7)
        f["prepared_roll7"] = _roll(prep, 7)
        denom = _roll(prep, 7, "sum")
        f["sell_through_roll7"] = (_roll(sold, 7, "sum") / denom.where(denom > 0)).clip(0, 1)
        f["days_of_history"] = np.arange(len(f))
        f["restaurant_id"] = rid
        parts.append(f.loc[g.index])
    out = pd.concat(parts).rename_axis("date").reset_index()
    out["prep_vs_recent_sales"] = out["meals_prepared"] / (out["sold_roll7"] + 1)
    return add_calendar(out)


def build_surplus(df: pd.DataFrame, with_target: bool = True):
    """Returns (frame with features [+ target + keys], X columns). Rows without a target are kept when with_target=False."""
    f = add_surplus_history(df)
    f[SURPLUS_TARGET] = f["meals_prepared"] - f["meals_sold"]
    for c in SURPLUS_CAT:
        f[c] = f[c].astype("object").where(f[c].notna(), "unknown")
    if with_target:
        f = f[f[SURPLUS_TARGET].notna()].reset_index(drop=True)
    return f


# ----------------------------------------------------------------------------- demand
DEMAND_TARGET = "requested_servings"
DEMAND_NUM = [
    "dow", "month", "is_weekend", "temp_c", "rainfall_mm", "req_lag1", "req_lag7", "req_roll7", "req_roll28",
    "req_trend", "donated_roll7", "fulfil_rate_roll7",
]
DEMAND_CAT = ["location_id", "food_category"]


def add_demand_history(df: pd.DataFrame) -> pd.DataFrame:
    """df: location_id, food_category, date, requested_servings, fulfilled_servings, donated_servings."""
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    for c in ("fulfilled_servings", "donated_servings"):
        if c not in df:
            df[c] = np.nan
    parts = []
    for (loc, cat), g in df.groupby(["location_id", "food_category"], sort=False):
        g = g.drop_duplicates("date").sort_values("date").set_index("date")
        f = g.reindex(pd.date_range(g.index.min(), g.index.max(), freq="D"))
        req, ful, don = f["requested_servings"], f["fulfilled_servings"], f["donated_servings"]
        f["req_lag1"], f["req_lag7"] = req.shift(1), req.shift(7)
        f["req_roll7"], f["req_roll28"] = _roll(req, 7), _roll(req, 28, min_periods=7)
        f["req_trend"] = f["req_roll7"] / (f["req_roll28"] + 1)
        f["donated_roll7"] = _roll(don, 7)
        rs = _roll(req, 7, "sum")
        f["fulfil_rate_roll7"] = (_roll(ful, 7, "sum") / rs.where(rs > 0)).clip(0, 1)
        f["location_id"], f["food_category"] = loc, cat
        parts.append(f.loc[g.index])
    return add_calendar(pd.concat(parts).rename_axis("date").reset_index())


def build_demand(df: pd.DataFrame, with_target: bool = True) -> pd.DataFrame:
    f = add_demand_history(df)
    if with_target:
        f = f[f[DEMAND_TARGET].notna()].reset_index(drop=True)
    return f


# ----------------------------------------------------------------------------- waste risk
RISK_NUM = [
    "quantity_servings", "hours_to_expiry", "request_count", "requested_servings_so_far", "coverage",
    "nearest_ngo_km", "ngos_within_10km", "ngo_fulfilment_rate", "local_demand_servings_per_day",
    "quantity_vs_demand", "listed_hour", "is_weekend",
]
RISK_CAT = ["food_category"]


def add_risk_derived(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["coverage"] = (df["requested_servings_so_far"] / df["quantity_servings"]).clip(0, 1)
    df["quantity_vs_demand"] = df["quantity_servings"] / (df["local_demand_servings_per_day"] + 1)
    df["food_category"] = df["food_category"].astype("object").where(df["food_category"].notna(), "unknown")
    return df
