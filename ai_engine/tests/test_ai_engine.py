"""AI engine tests: leakage guards, cleaning, rule-based risk, retraining decisions.
Run from the project root:  pytest ai_engine/tests"""
import numpy as np
import pandas as pd

from ai_engine import features as F
from ai_engine.models import waste_risk_rules as rules
from ai_engine.preprocessing.clean import clean_demand, clean_surplus
from ai_engine.training.common import three_way_time_split
from ai_engine.training.retrain import decide


def days(n=40, rid="R1", start="2025-01-01", sold=lambda i: 100 + i):
    d = pd.date_range(start, periods=n)
    return pd.DataFrame({"restaurant_id": rid, "date": d, "restaurant_type": "restaurant", "food_category": "cooked_meals",
                         "meals_prepared": [sold(i) + 20 for i in range(n)], "meals_sold": [sold(i) for i in range(n)],
                         "temp_c": 30.0, "rainfall_mm": 0.0, "humidity_pct": 60.0})


def feats(df):
    return F.build_surplus(df).set_index("date")


# ---------------------------------------------------------------- leakage guards
def test_features_never_use_the_rows_own_sales():
    base = feats(days())
    tampered_df = days()
    tampered_df.loc[30, "meals_sold"] = 5000                       # change sold on ONE day
    tampered_df.loc[30, "meals_prepared"] = 5100
    after = feats(tampered_df)
    day = pd.Timestamp("2025-01-01") + pd.Timedelta(days=30)
    for col in ["sold_lag1", "sold_lag7", "sold_roll7", "surplus_lag1", "surplus_lag7", "surplus_roll7", "sell_through_roll7"]:
        assert np.isclose(base.loc[day, col], after.loc[day, col], equal_nan=True), f"{col} leaked the same-day value"


def test_future_rows_cannot_change_past_features():
    a = feats(days(40))
    b = feats(days(40).assign(meals_sold=lambda d: np.where(d.index > 25, 9, d.meals_sold)))
    early = pd.Timestamp("2025-01-01") + pd.Timedelta(days=20)
    for col in F.SURPLUS_NUM:
        assert np.isclose(a.loc[early, col], b.loc[early, col], equal_nan=True), f"{col} changed when only FUTURE rows changed"


def test_lag7_is_seven_calendar_days_even_with_gaps():
    df = days(30)
    df = df.drop(index=[10, 11, 12])                               # three missing days
    f = feats(df)
    day = pd.Timestamp("2025-01-01") + pd.Timedelta(days=20)
    expect = 100 + 13                                              # sold on calendar day 13
    assert f.loc[day, "sold_lag7"] == expect


def test_inference_row_with_unknown_sales_gets_proper_lags():
    hist = days(20)
    today = pd.DataFrame({"restaurant_id": "R1", "date": [pd.Timestamp("2025-01-21")], "restaurant_type": "restaurant",
                          "food_category": "cooked_meals", "meals_prepared": [150], "meals_sold": [np.nan],
                          "temp_c": 31.0, "rainfall_mm": 0.0, "humidity_pct": 60.0})
    f = F.build_surplus(pd.concat([hist, today]), with_target=False)
    row = f[f["date"] == pd.Timestamp("2025-01-21")].iloc[0]
    assert row["sold_lag1"] == 119 and row["sold_lag7"] == 113 and np.isnan(row["surplus_meals"])


def test_demand_features_use_only_the_past():
    d = pd.date_range("2025-01-01", periods=40)
    df = pd.DataFrame({"location_id": "L", "food_category": "bakery", "date": d, "requested_servings": np.arange(40) + 10.0,
                       "fulfilled_servings": np.arange(40) + 5.0, "donated_servings": 8.0, "temp_c": 30.0, "rainfall_mm": 0.0})
    a = F.build_demand(df).set_index("date")
    df2 = df.copy(); df2.loc[30, "requested_servings"] = 9999.0
    b = F.build_demand(df2).set_index("date")
    day = d[30]
    for col in ("req_lag1", "req_lag7", "req_roll7", "req_roll28", "fulfil_rate_roll7"):
        assert np.isclose(a.loc[day, col], b.loc[day, col], equal_nan=True)


def test_time_split_is_chronological_and_disjoint():
    df = F.build_surplus(days(200))
    tr, va, te, _ = three_way_time_split(df)
    assert tr["date"].max() < va["date"].min() and va["date"].max() < te["date"].min()
    assert len(tr) + len(va) + len(te) == len(df)


# ---------------------------------------------------------------- cleaning
def test_cleaning_removes_duplicates_and_impossible_rows():
    df = days(10)
    df = pd.concat([df, df.iloc[[0]]])
    df.loc[3, "meals_sold"] = df.loc[3, "meals_prepared"] + 5      # sold more than prepared
    df.loc[4, "temp_c"] = 99.0                                       # impossible
    out, rep = clean_surplus(df)
    assert rep["duplicates_removed"] == 1 and rep["dropped_invalid_quantities"] == 1
    assert rep["temp_c_out_of_range_set_to_missing"] == 1 and out["temp_c"].isna().sum() == 1


def test_demand_cleaning_flags_fulfilled_above_requested():
    df = pd.DataFrame({"location_id": "L", "food_category": "dairy", "date": pd.date_range("2025-01-01", periods=3),
                       "requested_servings": [10, 5, 7], "fulfilled_servings": [4, 9, 7]})
    out, rep = clean_demand(df)
    assert rep["fulfilled_above_requested_set_to_missing"] == 1


# ---------------------------------------------------------------- rule-based risk
BASE = dict(quantity_servings=40, hours_to_expiry=3, requested_servings_so_far=0, nearest_ngo_km=12,
            ngos_within_10km=0, ngo_fulfilment_rate=0.4, local_demand_servings_per_day=20)


def test_risk_high_when_everything_is_bad_and_low_when_good():
    bad = rules.score(BASE)
    good = rules.score({**BASE, "hours_to_expiry": 20, "requested_servings_so_far": 40, "nearest_ngo_km": 1,
                        "ngos_within_10km": 6, "ngo_fulfilment_rate": 0.95, "local_demand_servings_per_day": 200})
    assert bad["label"] == "high" and good["label"] == "low" and bad["score"] > good["score"]
    assert bad["is_trained_model"] is False and bad["method"] == "rule_based"


def test_risk_is_monotonic_in_the_obvious_directions():
    s = lambda **k: rules.score({**BASE, **k})["score"]
    assert s(requested_servings_so_far=30) < s(requested_servings_so_far=0)
    assert s(hours_to_expiry=18) < s(hours_to_expiry=2)
    assert s(nearest_ngo_km=1) < s(nearest_ngo_km=14)
    assert s(ngo_fulfilment_rate=0.95) < s(ngo_fulfilment_rate=0.2)


def test_risk_handles_missing_inputs_and_explains_itself():
    r = rules.score({"quantity_servings": 10, "hours_to_expiry": 5, "requested_servings_so_far": 0,
                     "nearest_ngo_km": None, "ngos_within_10km": float("nan")})
    assert 0 <= r["score"] <= 100 and r["explanation"] and len(r["factors"]) == 6
    assert abs(sum(rules.WEIGHTS.values()) - 1) < 1e-9


# ---------------------------------------------------------------- retraining gate
def d(**o):
    base = dict(new_rows=500, min_new=200, holdout_rows=100, min_holdout=60, candidate_error=9.0, active_error=10.0, margin=0.02)
    base.update(o); return decide(**base)


def test_no_retraining_without_enough_new_rows():
    assert d(new_rows=50)["action"] == "skip"
    assert d(new_rows=50, force=True)["action"] == "promote"


def test_needs_enough_real_holdout_to_judge():
    assert d(holdout_rows=20)["action"] == "keep_active"


def test_candidate_must_be_clearly_better_to_replace_active():
    assert d(candidate_error=9.0, active_error=10.0)["action"] == "promote"
    assert d(candidate_error=9.9, active_error=10.0)["action"] == "keep_active"      # only 1% better
    assert d(candidate_error=11.0, active_error=10.0)["action"] == "keep_active"     # worse
    assert d(candidate_error=None)["action"] == "keep_active"
    assert d(active_error=None)["action"] == "promote"
