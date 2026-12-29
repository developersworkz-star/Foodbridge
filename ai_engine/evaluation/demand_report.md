# Demand model report (v0007)

> **Synthetic-data experiment.** Every training row is synthetic. These numbers measure how well the pipeline recovers the generator's assumptions, not real-world performance.

Selected on validation MAE: **ridge**. Test MAE 3.151 servings/day (RMSE 4.616, R² 0.8383); **no meaningful improvement** over the best simple baseline (`location_category_weekday_mean`; difference -0.8%). A simple average does about as well on this data. Average daily requests per location and category in the training data: 12.237 servings/day.

## Model comparison (chronological split; the test period is never used for selection)

| model | type | validation MAE | test MAE | test RMSE | test R² |
|---|---|---|---|---|---|
| global_mean | baseline | 8.434 | 7.948 | 11.515 | -0.0067 |
| location_category_weekday_mean | baseline | 4.037 | 3.126 | 4.674 | 0.8341 |
| same_weekday_last_week | baseline | 4.58 | 4.261 | 6.246 | 0.7038 |
| ridge | model | 3.361 | 3.151 | 4.616 | 0.8383 |
| random_forest | model | 3.401 | 3.175 | 4.639 | 0.8366 |
| gradient_boosting | model | 3.385 | 3.111 | 4.567 | 0.8417 |

## Unseen locations

Held out: Chennai-Central, Vijayawada-North

| scenario | mae | rmse | r2 | n |
|---|---|---|---|---|
| model never saw these locations | 3.475 | 4.917 | 0.8718 | 1764 |
| same rows, locations were in training | 3.438 | 4.808 | 0.8774 | 1764 |

## Uncertainty

80% interval half-width from validation residuals: ±5.23 servings/day. Empirical coverage on the test period: 0.824 (target 0.80). The cautious 'recommended quantity' (prediction minus the median error) was met or exceeded on 0.768 of test days (target about 0.75).

## Top features

| feature | importance |
|---|---|


## Data cleaning

```
rows_in: 43904
dropped_missing_core_fields: 0
duplicates_removed: 44
dropped_invalid_quantities: 0
fulfilled_above_requested_set_to_missing: 0
temp_c_out_of_range_set_to_missing: 0
rainfall_mm_out_of_range_set_to_missing: 0
outliers_flagged_not_removed: 697
rows_out: 43860
```
