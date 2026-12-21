# Data sources, and what is NOT real

## What the training data actually is
**Every row in the three CSVs in this folder is synthetic.** They were produced by `generate_datasets.py` (seed 42) and every
row carries `is_synthetic=True` and `data_source=synthetic_generator_v1`. Nothing was downloaded from Kaggle, FAO, WRI or any
other site, and nothing here was scraped. Weather values inside the CSVs are simulated too.

| File | Rows | What it simulates |
|---|---|---|
| `restaurant_surplus_dataset.csv` | ~26k | 36 businesses x 2 years of daily meals prepared / sold, with weekly rhythm, monsoon rain effects and habitual over-preparation |
| `food_demand_dataset.csv` | ~44k | 10 locations x 6 food categories x 2 years of daily requested / donated / fulfilled servings, with weekly + yearly seasonality and slow growth |
| `food_waste_risk_dataset.csv` | ~8k | listing snapshots with an invented claim-probability formula that decides how much food stays unclaimed |

Deliberate defects are injected so the cleaning code is exercised: missing values, duplicate rows, sold > prepared, and
impossible sensor values. The cleaning report in `evaluation/*_report.md` lists what was removed.

**Consequence:** every metric computed on these files measures how well the pipeline recovers the assumptions written into the
generator. They say nothing about how well real restaurant surplus, real NGO demand or real food waste can be predicted.

## Public datasets you could evaluate later (NOT used, NOT inspected)
These are starting points to research. I could not browse or download from the environment where this was built, so none of
them has been checked for columns, licence or quality. Check each before use.
- **FAO Food Loss and Waste Database, WRI Food Loss & Waste Protocol material, UNEP Food Waste Index:** aggregate country/sector
  statistics. Useful for context and impact estimates, **not** restaurant-level labelled training rows.
- **Kaggle** (search: "restaurant sales", "food waste", "canteen leftovers"): quality and licences vary widely. Before using any
  dataset check: source and licence, whether rows are per restaurant per day, whether leftovers are actually recorded, date
  range, missing data, and whether the data could leak the target.

## Real data the platform collects itself (the long-term source)
Firestore collections written by the backend, each with `source: "real"` and `validated: true/false`:
- `restaurant_history`: donors record daily prepared / sold / donated / discounted / expired. Weather is attached from
  Open-Meteo and listed under `estimated_fields` (it was fetched, not recorded by the donor).
- `demand_history`: one row per food request (location = the listing's city), with fulfilled servings added on completion.
- `food_listing_history`: a snapshot of risk factors when a listing is published and its outcome when it ends
  (cancelled listings are not valid labels).
Only `source == "real"` and `validated == true` rows are ever used by `retrain.py`.

## Weather: Open-Meteo
Used at prediction time (forecast) and to attach weather to recorded days. Terms checked in December 2026:
the free API is for **non-commercial use only**, under 10,000 calls/day, 5,000/hour and 600/minute, with CC BY 4.0
attribution ("Weather data by Open-Meteo.com", shown in the app). A commercial product needs a paid plan or a self-hosted instance.
Results are cached 6 hours in the backend to stay far below the limits.
