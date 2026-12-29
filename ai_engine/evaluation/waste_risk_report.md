# Waste-risk report (v0007)

> **Synthetic-data experiment.** Labels come from the generator's own claim-probability formula, so these scores show whether the pipeline can recover that relationship, not how well real food waste can be predicted. **The live product uses the rule-based score, not this classifier.**

Class balance (all rows): {'low': 0.403, 'medium': 0.323, 'high': 0.274}.

Selected on validation macro-F1: **logistic_regression** (test accuracy 0.7473, macro precision 0.7486, macro recall 0.7444, macro F1 0.7462).

## Comparison (chronological split)

| model | type | val F1 (macro) | test accuracy | test precision | test recall | test F1 (macro) |
|---|---|---|---|---|---|---|
| always_predict_majority_class | baseline | 0.1944 | 0.3873 | 0.1291 | 0.3333 | 0.1861 |
| rule_based_score (production) | baseline | 0.5818 | 0.5955 | 0.6509 | 0.5729 | 0.5776 |
| logistic_regression | model | 0.7444 | 0.7473 | 0.7486 | 0.7444 | 0.7462 |
| random_forest | model | 0.7227 | 0.7347 | 0.7348 | 0.7339 | 0.7343 |
| gradient_boosting | model | 0.7285 | 0.7533 | 0.7535 | 0.7528 | 0.7531 |

## Confusion matrix on the test period (rows = actual, columns = predicted)

| actual \ predicted | low | medium | high |
|---|---|---|---|
| low | 487 | 92 | 5 |
| medium | 119 | 320 | 69 |
| high | 0 | 96 | 320 |

## Per-class (test)

| class | precision | recall | f1 | support |
|---|---|---|---|---|
| low | 0.8036 | 0.8339 | 0.8185 | 584 |
| medium | 0.6299 | 0.6299 | 0.6299 | 508 |
| high | 0.8122 | 0.7692 | 0.7901 | 416 |

Production eligibility: **no**.
