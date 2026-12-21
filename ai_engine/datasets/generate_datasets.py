"""Generate the three SYNTHETIC development datasets.

    python -m ai_engine.datasets.generate_datasets          (run from the project root)

EVERY row is synthetic and labelled `is_synthetic=True`. These files exist so the pipeline (cleaning, features,
splits, training, evaluation, inference) can be built and tested before real restaurants have recorded data.
They encode simple, plausible assumptions (weekly rhythm, monsoon rain lowering walk-in sales, restaurants
over-preparing by a habitual margin, ...). Metrics computed on them measure how well the pipeline recovers
those assumptions. They say NOTHING about real restaurant performance.
Deliberate defects are injected (missing values, duplicates, impossible rows) to exercise the cleaning code.
"""
import argparse

import numpy as np
import pandas as pd

from ai_engine.config import BUSINESS_TYPES, DATASETS, RISK_HIGH_AT, RISK_MEDIUM_AT, SEED

START, END = "2024-01-01", "2025-12-31"
SOURCE = "synthetic_generator_v1"
CITIES = {  # name: (temperature offset C, demand scale)
    "Vijayawada": (1.5, 1.0), "Guntur": (1.0, 0.8), "Visakhapatnam": (-0.5, 1.1), "Hyderabad": (0.5, 1.6), "Chennai": (1.0, 1.7),
}


def _weather(rng: np.random.Generator, dates: pd.DatetimeIndex, t_off: float) -> pd.DataFrame:
    doy = dates.dayofyear.to_numpy()
    monsoon = np.exp(-(((doy - 230) / 45.0) ** 2))
    temp = 30 + 7 * np.sin(2 * np.pi * (doy - 100) / 365) + t_off - 3 * monsoon + rng.normal(0, 1.8, len(dates))
    rain = np.where(rng.random(len(dates)) < 0.05 + 0.5 * monsoon, rng.gamma(1.5, 9.0, len(dates)), 0.0)
    hum = np.clip(55 + 25 * monsoon + 15 * (rain > 0) + rng.normal(0, 6, len(dates)), 20, 100)
    return pd.DataFrame({"date": dates, "temp_c": temp.round(1), "rainfall_mm": rain.round(1), "humidity_pct": hum.round(0)})


# --------------------------------------------------------------------------------------------- surplus
TYPE_PROFILE = {   # base meals/day, weekday multipliers Mon..Sun, rain sensitivity, forecast noise range, default category
    "restaurant": (180, [0.85, 0.85, 0.9, 0.95, 1.15, 1.35, 1.25], 0.9, (0.06, 0.14), ["cooked_meals"]),
    "hotel": (320, [0.9, 0.9, 0.95, 1.0, 1.1, 1.2, 1.15], 0.4, (0.05, 0.10), ["cooked_meals"]),
    "supermarket": (420, [0.9, 0.85, 0.9, 0.95, 1.1, 1.3, 1.25], 0.5, (0.07, 0.13), ["produce", "packaged", "dairy"]),
    "bakery": (150, [1.0, 1.0, 1.0, 1.0, 1.05, 1.25, 1.2], 0.6, (0.08, 0.16), ["bakery"]),
    "event_organizer": (260, [0.3, 0.3, 0.4, 0.5, 1.0, 1.9, 1.6], 0.1, (0.03, 0.07), ["cooked_meals"]),
    "other_food_business": (120, [0.95, 0.95, 1.0, 1.0, 1.05, 1.1, 1.0], 0.6, (0.07, 0.15), ["packaged", "beverages", "other"]),
}
TYPE_WEIGHTS = [0.34, 0.10, 0.14, 0.20, 0.08, 0.14]


def make_surplus(rng: np.random.Generator, n_restaurants: int = 36) -> pd.DataFrame:
    dates = pd.date_range(START, END, freq="D")
    weather = {c: _weather(rng, dates, off) for c, (off, _) in CITIES.items()}
    season = np.sin(2 * np.pi * (dates.dayofyear.to_numpy() - 60) / 365)
    rows = []
    for i in range(n_restaurants):
        rtype = str(rng.choice(BUSINESS_TYPES, p=TYPE_WEIGHTS))
        base, dow_mult, rain_sens, (fn_lo, fn_hi), cats = TYPE_PROFILE[rtype]
        city = str(rng.choice(list(CITIES)))
        base *= CITIES[city][1] * rng.lognormal(0, 0.25)
        bias = float(np.clip(rng.normal(0.10, 0.05), 0.0, 0.3))        # habitual over-preparation
        fnoise = rng.uniform(fn_lo, fn_hi)
        cat = str(rng.choice(cats))
        w = weather[city]
        rain, temp = w["rainfall_mm"].to_numpy(), w["temp_c"].to_numpy()
        wf = 1 - 0.20 * rain_sens * (rain > 10) - 0.10 * rain_sens * ((rain > 2) & (rain <= 10)) - 0.05 * (temp > 38)
        mean_d = base * np.array(dow_mult)[dates.dayofweek] * (1 + 0.10 * season) * wf
        if rtype == "event_organizer":                                   # lumpy: big events on some days, near-nothing otherwise
            event = rng.random(len(dates)) < np.where(dates.dayofweek >= 5, 0.35, 0.08)
            mean_d = mean_d * np.where(event, 2.2, 0.15)
        demand = np.maximum(0, np.round(mean_d * rng.lognormal(0, 0.18, len(dates))))
        prepared = np.maximum(5, np.round(mean_d * rng.lognormal(0, fnoise, len(dates)) * (1 + bias)))
        sold = np.minimum(prepared, demand)
        rows.append(pd.DataFrame({
            "restaurant_id": f"R{i + 1:03d}", "date": dates, "city": city, "restaurant_type": rtype, "food_category": cat,
            "meals_prepared": prepared.astype(int), "meals_sold": sold.astype(int),
            "temp_c": temp, "rainfall_mm": rain, "humidity_pct": w["humidity_pct"].to_numpy(),
        }))
    df = pd.concat(rows, ignore_index=True)
    df["meals_donated"] = 0   # real platform records these; the generator doesn't model them
    df["surplus_meals"] = df["meals_prepared"] - df["meals_sold"]
    # ---- deliberate defects for the cleaning code
    for col, frac in (("temp_c", 0.03), ("rainfall_mm", 0.03), ("humidity_pct", 0.03), ("food_category", 0.004), ("meals_sold", 0.003)):
        df.loc[rng.random(len(df)) < frac, col] = np.nan
    bad = rng.choice(len(df), 12, replace=False)
    df.loc[bad, "meals_sold"] = df.loc[bad, "meals_prepared"] + rng.integers(5, 40, 12)         # sold more than prepared
    df.loc[rng.choice(len(df), 6, replace=False), "temp_c"] = 99.0                                 # impossible sensor value
    df = pd.concat([df, df.sample(frac=0.0015, random_state=SEED)], ignore_index=True)           # duplicates
    df["surplus_meals"] = df["meals_prepared"] - df["meals_sold"]
    df["is_synthetic"], df["data_source"] = True, SOURCE
    return df.sample(frac=1, random_state=SEED).reset_index(drop=True)


# --------------------------------------------------------------------------------------------- demand
CAT_SHARE = {"cooked_meals": 0.40, "bakery": 0.18, "produce": 0.14, "dairy": 0.08, "packaged": 0.14, "beverages": 0.06}


def make_demand(rng: np.random.Generator) -> pd.DataFrame:
    dates = pd.date_range(START, END, freq="D")
    season = np.sin(2 * np.pi * (dates.dayofyear.to_numpy() - 20) / 365)
    growth = 1 + 0.0007 * np.arange(len(dates))                       # platform slowly gains users
    rows = []
    for city, (off, scale) in CITIES.items():
        for k in range(2):                                             # two areas per city -> 10 locations
            loc = f"{city}-{'Central' if k == 0 else 'North'}"
            w = _weather(rng, dates, off)
            loc_base = 55 * scale * (1.0 if k == 0 else 0.7) * rng.lognormal(0, 0.12)
            dow = np.array([0.95, 0.95, 1.0, 1.0, 1.1, 1.15, 1.0])[dates.dayofweek]
            for cat, share in CAT_SHARE.items():
                lam = loc_base * share * dow * (1 + 0.12 * season) * growth * (1 + 0.10 * (w["rainfall_mm"].to_numpy() > 10))
                requested = rng.poisson(np.maximum(lam, 0.1) * rng.lognormal(0, 0.12, len(dates)))
                donated = rng.poisson(np.maximum(lam, 0.1) * rng.uniform(0.5, 1.1))
                rows.append(pd.DataFrame({
                    "location_id": loc, "food_category": cat, "date": dates, "requested_servings": requested,
                    "donated_servings": donated, "fulfilled_servings": np.minimum(requested, donated),
                    "temp_c": w["temp_c"].to_numpy(), "rainfall_mm": w["rainfall_mm"].to_numpy(),
                }))
    df = pd.concat(rows, ignore_index=True)
    for col, frac in (("temp_c", 0.02), ("rainfall_mm", 0.02), ("donated_servings", 0.01)):
        df.loc[rng.random(len(df)) < frac, col] = np.nan
    spikes = rng.choice(len(df), 30, replace=False)
    df.loc[spikes, "requested_servings"] = (df.loc[spikes, "requested_servings"] * 6).astype(int)  # unusual surges (kept; flagged as outliers)
    df = pd.concat([df, df.sample(frac=0.001, random_state=SEED)], ignore_index=True)
    df["is_synthetic"], df["data_source"] = True, SOURCE
    return df.sample(frac=1, random_state=SEED).reset_index(drop=True)


# --------------------------------------------------------------------------------------------- waste risk
def make_risk(rng: np.random.Generator, n: int = 8000) -> pd.DataFrame:
    cats = ["cooked_meals", "bakery", "produce", "dairy", "packaged", "beverages", "other"]
    cat_effect = {"cooked_meals": -0.3, "bakery": 0.1, "produce": 0.2, "dairy": 0.0, "packaged": 0.5, "beverages": 0.4, "other": 0.0}
    t0 = pd.Timestamp(START)
    listed_at = t0 + pd.to_timedelta(rng.integers(0, 730 * 24 * 60, n), unit="m")
    food = rng.choice(cats, n, p=[0.38, 0.16, 0.12, 0.06, 0.14, 0.08, 0.06])
    qty = np.clip(rng.lognormal(3.3, 0.8, n), 5, 400).round()
    hours = np.clip(rng.gamma(2.2, 4.0, n) + 1, 1, 48).round(1)
    nearest = np.clip(rng.lognormal(1.0, 0.8, n), 0.3, 40).round(1)
    within10 = rng.poisson(np.maximum(0.2, 6 - 0.5 * nearest))
    fulfil = rng.beta(6, 3, n).round(2)
    demand = np.clip(rng.lognormal(4.2, 0.6, n), 8, 600).round()
    req_count = rng.poisson(np.minimum(0.5 * within10, 4) * (1 - np.exp(-hours / 10)))
    req_serv = np.minimum(qty * 1.2, req_count * rng.uniform(0.2, 0.7, n) * qty).round()
    coverage = np.clip(req_serv / qty, 0, 1)
    z = (-2.8 + 1.1 * np.log(demand / qty) + 1.5 * np.exp(-nearest / 8) + 1.3 * (1 - np.exp(-hours / 6))
         + 2.0 * coverage + 1.2 * (fulfil - 0.6) - np.array([cat_effect[c] for c in food]) + rng.normal(0, 0.55, n))
    claimed = 1 / (1 + np.exp(-z))
    unclaimed = np.clip(1 - claimed + rng.normal(0, 0.07, n), 0, 1).round(3)
    label = np.where(unclaimed >= RISK_HIGH_AT, "high", np.where(unclaimed >= RISK_MEDIUM_AT, "medium", "low"))
    df = pd.DataFrame({
        "listing_id": [f"L{i:05d}" for i in range(n)], "listed_at": listed_at, "food_category": food,
        "quantity_servings": qty.astype(int), "hours_to_expiry": hours, "request_count": req_count,
        "requested_servings_so_far": req_serv.astype(int), "nearest_ngo_km": nearest, "ngos_within_10km": within10,
        "ngo_fulfilment_rate": fulfil, "local_demand_servings_per_day": demand.astype(int),
        "listed_hour": listed_at.hour, "is_weekend": (listed_at.dayofweek >= 5).astype(int),
        "unclaimed_fraction_at_expiry": unclaimed, "risk_label": label,
    })
    for col, frac in (("nearest_ngo_km", 0.02), ("ngo_fulfilment_rate", 0.03), ("local_demand_servings_per_day", 0.02)):
        df.loc[rng.random(n) < frac, col] = np.nan
    df = pd.concat([df, df.sample(frac=0.001, random_state=SEED)], ignore_index=True)
    df["listed_at"] = pd.to_datetime(df["listed_at"]).dt.strftime("%Y-%m-%d %H:%M")
    df["is_synthetic"], df["data_source"] = True, SOURCE
    return df.sample(frac=1, random_state=SEED).reset_index(drop=True)


def main(seed: int = SEED) -> None:
    rng = np.random.default_rng(seed)
    DATASETS.mkdir(parents=True, exist_ok=True)
    for name, fn in (("restaurant_surplus_dataset.csv", make_surplus), ("food_demand_dataset.csv", make_demand), ("food_waste_risk_dataset.csv", make_risk)):
        df = fn(rng)
        df.to_csv(DATASETS / name, index=False)
        print(f"{name}: {len(df):,} rows, {df.shape[1]} columns, all synthetic (seed {seed})")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=SEED)
    main(ap.parse_args().seed)
