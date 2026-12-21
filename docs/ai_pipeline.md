# AI pipeline

> **Read this first.** Every model here is currently trained on **synthetic (simulated) data**, because real restaurants haven't
> recorded data yet. The scores below measure how well the pipeline recovers the assumptions written into the data generator.
> They are **not** evidence of real-world accuracy, and the app labels every prediction with what it was trained on.

## What is implemented (and runs)
| Piece | Where |
|---|---|
| Synthetic dataset generator (3 CSVs, defects injected) | `ai_engine/datasets/generate_datasets.py` |
| Cleaning + validation with a per-step report | `ai_engine/preprocessing/clean.py` |
| Feature engineering shared by training AND live inference | `ai_engine/features.py` |
| Regression experiment (baselines vs Ridge / Random Forest / Gradient Boosting) | `ai_engine/training/regression.py` |
| Trainers | `train_surplus_model.py`, `train_demand_model.py`, `train_waste_risk_model.py`, `train_all.py` |
| Versioned model registry (`v0001/`, `active.json`) | `ai_engine/training/common.py`, `ai_engine/saved_models/` |
| Gated retraining on real data | `ai_engine/training/retrain.py` |
| Rule-based waste-risk score | `ai_engine/models/waste_risk_rules.py` |
| Inference service + endpoints | `backend/app/services/ai_inference.py`, `backend/app/api/ai.py` |
| Real data collection | `backend/app/repositories/history_repo.py`, `POST /api/history/restaurant-day` |
| Tests | `ai_engine/tests/` (14) and `backend/tests/test_ai_inference.py` |

## Leakage controls
- Every lag/rolling feature is computed from rows strictly **before** the row being predicted, on a gap-free daily calendar.
- A row's own sold / leftover / requested values are never inputs. Tests change a day's sales and prove its features don't move,
  and that changing *future* rows doesn't alter *past* features.
- At serving time, history on or after the target date is discarded (tested).
- Splits are chronological (60% train / 20% validation / 20% test by date). Models are **chosen on validation only**; the test
  period is scored once. A second test holds out whole restaurants/locations the model never saw.

## Results (synthetic data; test period never used for selection)
### Surplus (meals left over per restaurant-day)
Selected: **gradient_boosting**. Test MAE **27.512** meals, RMSE 39.605, R² 0.3921.
Best simple baseline (`restaurant_weekday_mean`) MAE 32.367, so **15.0% lower error**.
Unseen restaurants: MAE 23.957 (vs 23.388 when seen).
80% interval half-width ±45.751 meals, empirical test coverage 0.828.
The cautious "recommended listing quantity" (prediction minus the median error) was met or exceeded on
0.78 of test days (target about 0.75).
R² is modest on purpose: day-to-day demand shocks are random in the generator, so most variance is unpredictable.

### Demand (requested servings per location, category and day)
Selected: **ridge**. Test MAE **3.151**, RMSE 4.616, R² 0.8383.
Best simple baseline (`location_category_weekday_mean`) MAE 3.126: the model is **-0.8% vs that baseline, i.e. no meaningful improvement**.
On this data a plain "average for that location, category and weekday" does about as well. The app says so
(`beats_baseline: false` in `/api/ai/model-status`). It may differ on real data, which is why retraining is gated on real hold-out scores.

### Waste risk (low / medium / high chance food goes unclaimed)
| model | test accuracy | macro precision | macro recall | macro F1 |
|---|---|---|---|---|
| always_predict_majority_class | 0.3873 | 0.1291 | 0.3333 | 0.1861 |
| rule_based_score (production) | 0.5955 | 0.6509 | 0.5729 | 0.5776 |
| logistic_regression | 0.7473 | 0.7486 | 0.7444 | 0.7462 |
| random_forest | 0.7347 | 0.7348 | 0.7339 | 0.7343 |
| gradient_boosting | 0.7533 | 0.7535 | 0.7528 | 0.7531 |

Class balance: {'low': 0.403, 'medium': 0.323, 'high': 0.274}. The labels come from the generator's own formula, so the trained classifier's score only shows
the pipeline can recover that relationship. **Production uses the transparent rule-based score** (hand-set weights and thresholds,
not fitted to data). The classifier is saved as an experiment and is **not activated** unless it was trained on at least 500 real,
outcome-labelled listings. Confusion matrix and per-class scores: `ai_engine/evaluation/waste_risk_report.md`.

## Real data collection
| Collection | Written when | Used for |
|---|---|---|
| `restaurant_history` | a donor records a day (Insights page) | surplus model |
| `demand_history` | a food request is made; `fulfilled_servings` added on completion | demand model |
| `food_listing_history` | snapshot at publish; outcome at expiry (cancelled = not a valid label) | waste-risk classifier |
Each record has `source: "real"`, a `validated` flag, and (for weather) `estimated_fields` so fetched values are distinguishable from recorded ones.

## Retraining
`python -m ai_engine.training.retrain --model surplus` (or `demand`). It never retrains on every listing:
1. needs at least **200** (surplus) / **300** (demand) NEW validated real rows since the active model was trained;
2. needs a chronological real hold-out of at least **60** rows, otherwise it keeps the active model;
3. trains a candidate on synthetic base data + real training rows, then scores candidate **and** active model on the same real hold-out;
4. promotes the candidate only if its error is at least **2% lower**; otherwise the active model stays. The candidate is still saved
   (inactive) with its decision, and a record goes to `model_training_metadata`.
`--dry-run` decides without saving. The gate logic is unit-tested; on simulated rows a candidate that was 0.7% better was correctly *not* promoted.
For free-tier use run it manually, or use the optional scheduled workflow `.github/workflows/retrain.yml`.

## Operational notes
- Saved models record the scikit-learn version. If yours differs, `/api/ai/*` returns a clear 503 telling you to run
  `python -m ai_engine.training.train_all` (about a minute) from the project folder. Do this once after installing.
- Weather comes from Open-Meteo: free for **non-commercial** use only (see `ai_engine/datasets/DATA_SOURCES.md`).
- Humidity isn't fetched at prediction time (the model treats it as missing); it was a low-importance feature.
