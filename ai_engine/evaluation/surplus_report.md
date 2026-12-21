# Surplus model report (v0006)

> **Synthetic-data experiment.** Every training row is synthetic. These numbers measure how well the pipeline recovers the generator's assumptions, not real-world performance.

Selected on validation MAE: **gradient_boosting**. Test MAE 27.43 meals (RMSE 39.409, R² 0.3981); 15.3% lower MAE than the best simple baseline (`restaurant_weekday_mean`). Average surplus per restaurant-day in the training data: 39.846 meals.

## Model comparison (chronological split; the test period is never used for selection)

| model | type | validation MAE | test MAE | test RMSE | test R² |
|---|---|---|---|---|---|
| global_mean | baseline | 39.165 | 36.271 | 50.879 | -0.0033 |
| restaurant_weekday_mean | baseline | 35.804 | 32.367 | 45.132 | 0.2106 |
| same_weekday_last_week | baseline | 46.707 | 41.053 | 62.923 | -0.5345 |
| ridge | model | 30.558 | 27.864 | 39.56 | 0.3935 |
| random_forest | model | 30.43 | 27.486 | 39.58 | 0.3929 |
| gradient_boosting | model | 30.347 | 27.43 | 39.409 | 0.3981 |

## Unseen restaurants

Held out: R003, R004, R015, R021, R024, R031, R034

| scenario | mae | rmse | r2 | n |
|---|---|---|---|---|
| model never saw these restaurants | 23.871 | 33.28 | 0.3511 | 1026 |
| same rows, restaurants were in training | 23.357 | 32.972 | 0.3631 | 1026 |

## Uncertainty

80% interval half-width from validation residuals: ±46.057 meals. Empirical coverage on the test period: 0.832 (target 0.80). The cautious 'recommended quantity' (prediction minus the median error) was met or exceeded on 0.779 of test days (target about 0.75).

## Top features

| feature | importance |
|---|---|
| meals_prepared | 0.5868 |
| prep_vs_recent_sales | 0.1842 |
| dow | 0.0597 |
| sold_lag7 | 0.0277 |
| sold_lag1 | 0.0217 |
| prepared_roll7 | 0.0187 |
| is_weekend | 0.0164 |
| surplus_lag7 | 0.0139 |
| sold_roll7 | 0.0136 |
| surplus_roll7 | 0.0122 |

## Data cleaning

```
rows_in: 26355
dropped_missing_core_fields: 83
duplicates_removed: 39
dropped_invalid_quantities: 12
temp_c_out_of_range_set_to_missing: 6
rainfall_mm_out_of_range_set_to_missing: 0
humidity_pct_out_of_range_set_to_missing: 0
missing_values_remaining: {'temp_c': 814, 'rainfall_mm': 800, 'humidity_pct': 811, 'food_category': 104}
outliers_flagged_not_removed: 287
rows_out: 26221
```
