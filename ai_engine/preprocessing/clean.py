"""Cleaning + validation. Every step is counted so the evaluation report shows exactly what was removed or fixed."""
import numpy as np
import pandas as pd


def _bad_weather_to_nan(df: pd.DataFrame, rep: dict) -> None:
    rules = {"temp_c": (-10, 55), "rainfall_mm": (0, 500), "humidity_pct": (0, 100)}
    for col, (lo, hi) in rules.items():
        if col in df:
            bad = df[col].notna() & ~df[col].between(lo, hi)
            rep[f"{col}_out_of_range_set_to_missing"] = int(bad.sum())
            df.loc[bad, col] = np.nan


def _outliers_iqr(s: pd.Series) -> int:
    q1, q3 = s.quantile([0.25, 0.75])
    iqr = q3 - q1
    return int(((s < q1 - 3 * iqr) | (s > q3 + 3 * iqr)).sum())


def _need(df: pd.DataFrame, cols: list[str], name: str) -> None:
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise ValueError(f"{name} dataset is missing required columns: {missing}")


def clean_surplus(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    _need(df, ["restaurant_id", "date", "restaurant_type", "food_category", "meals_prepared", "meals_sold"], "surplus")
    rep: dict = {"rows_in": len(df)}
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    n = len(df); df = df.dropna(subset=["date", "restaurant_id", "meals_prepared", "meals_sold"]); rep["dropped_missing_core_fields"] = n - len(df)
    n = len(df); df = df.drop_duplicates(["restaurant_id", "date"], keep="first"); rep["duplicates_removed"] = n - len(df)
    n = len(df)
    df = df[(df["meals_prepared"] > 0) & (df["meals_sold"] >= 0) & (df["meals_sold"] <= df["meals_prepared"])]
    rep["dropped_invalid_quantities"] = n - len(df)        # e.g. sold more than prepared
    _bad_weather_to_nan(df, rep)
    rep["missing_values_remaining"] = {c: int(df[c].isna().sum()) for c in ("temp_c", "rainfall_mm", "humidity_pct", "food_category") if c in df}
    rep["outliers_flagged_not_removed"] = _outliers_iqr(df["meals_prepared"] - df["meals_sold"])
    rep["rows_out"] = len(df)
    return df.reset_index(drop=True), rep


def clean_demand(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    _need(df, ["location_id", "food_category", "date", "requested_servings"], "demand")
    rep: dict = {"rows_in": len(df)}
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    n = len(df); df = df.dropna(subset=["date", "location_id", "food_category", "requested_servings"]); rep["dropped_missing_core_fields"] = n - len(df)
    n = len(df); df = df.drop_duplicates(["location_id", "food_category", "date"], keep="first"); rep["duplicates_removed"] = n - len(df)
    n = len(df); df = df[df["requested_servings"] >= 0]; rep["dropped_invalid_quantities"] = n - len(df)
    if "fulfilled_servings" in df:
        bad = df["fulfilled_servings"].notna() & (df["fulfilled_servings"] > df["requested_servings"])
        rep["fulfilled_above_requested_set_to_missing"] = int(bad.sum()); df.loc[bad, "fulfilled_servings"] = np.nan
    _bad_weather_to_nan(df, rep)
    rep["outliers_flagged_not_removed"] = _outliers_iqr(df["requested_servings"])
    rep["rows_out"] = len(df)
    return df.reset_index(drop=True), rep


def clean_risk(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    _need(df, ["quantity_servings", "hours_to_expiry", "requested_servings_so_far", "request_count",
               "local_demand_servings_per_day", "listed_at", "risk_label"], "waste-risk")
    rep: dict = {"rows_in": len(df)}
    df = df.copy()
    df["listed_at"] = pd.to_datetime(df["listed_at"], errors="coerce")
    n = len(df); df = df.dropna(subset=["listed_at", "quantity_servings", "hours_to_expiry", "risk_label"]); rep["dropped_missing_core_fields"] = n - len(df)
    key = [c for c in ("listing_id",) if c in df] or ["listed_at", "quantity_servings", "food_category"]
    n = len(df); df = df.drop_duplicates(key, keep="first"); rep["duplicates_removed"] = n - len(df)
    n = len(df)
    df = df[(df["quantity_servings"] > 0) & (df["hours_to_expiry"] > 0) & (df["requested_servings_so_far"] >= 0)]
    rep["dropped_invalid_quantities"] = n - len(df)
    rep["missing_values_remaining"] = {c: int(df[c].isna().sum()) for c in ("nearest_ngo_km", "ngo_fulfilment_rate") if c in df}
    rep["outliers_flagged_not_removed"] = _outliers_iqr(df["quantity_servings"])
    rep["rows_out"] = len(df)
    return df.reset_index(drop=True), rep
