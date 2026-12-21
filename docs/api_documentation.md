# API (Phases 1–6)
Interactive docs at `/docs` in development.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | liveness |
| POST | `/api/auth/register` | Firebase ID token, no role yet | create profile + set role claim. Roles: donor, ngo, consumer, volunteer. Donors/NGOs start `pending`. 409 if already registered, 422 on bad input (incl. `admin`). |
| GET | `/api/auth/me` | ID token | current profile |
| GET | `/api/public/stats` | none | real impact totals (5-min cache); `donations: 0` means no real data yet |

Errors return `{"detail": "..."}` in plain language. Writes are rate-limited (`RATE_LIMIT_WRITE`).

## Phase 2 endpoints
| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/api/listings` | verified donor | Create a listing (validates times, quantities, images). Writes the listing, a private pickup doc and an optional full image. |
| GET | `/api/listings` | verified NGO, consumer, admin | Live unexpired listings, soonest expiry first. Filters: `q`, `category`, `free_only`, `discounted_only`, `max_price`. **Consumers only ever see discounted food.** Lazily marks expired listings. |
| POST | `/api/listings/{id}/cancel` | owning donor | Cancel an untouched listing; waiting requests are declined. 409 if servings are already reserved. |
| POST | `/api/requests` | verified NGO, consumer | `{listing_id, servings, note?}`. NGO requests start `pending`. Consumer reservations of discounted food are `accepted` instantly and reserve stock. |
| POST | `/api/requests/{id}/decision` | owning donor | `{action: "approve" \| "reject"}`. Approval re-checks stock inside a transaction and reserves servings. |
| POST | `/api/requests/{id}/cancel` | requester | Cancels a pending/accepted request and releases reserved servings. |
| GET | `/api/requests/{id}/pickup` | requester or donor | Exact address, notes and donor phone, only once the request is approved. |

Errors use `{"detail": "..."}`: 403 wrong role/unverified, 404 not found or not yours, 409 stock/expiry/duplicate conflicts, 422 validation.

### Reservation model
Pending requests do **not** hold stock. Servings are held only once a request is accepted. A listing becomes `reserved` when every serving is promised, and returns to `available` if a reservation is cancelled before expiry. Request-level states (`pending`, `accepted`, `rejected`, `cancelled`) carry the "requested/accepted" steps from the spec; listing-level states are `available`, `reserved`, `expired`, `cancelled` (pickup/delivery states arrive in Phase 3).

## Phase 3 endpoints
| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/api/listings?lat&lng&max_km&sort=distance` | verified NGO, consumer, admin | Same as Phase 2, plus coarse `lat`/`lng` per listing and an approximate `distance_km` when you pass a location. |
| GET | `/api/listings/recommended` | verified NGO | Live listings ranked for this NGO with `match_score` (0-100) and a plain-language `match_reason`. |
| POST | `/api/ai/recommend-ngos` | owning donor | `{listing_id, limit}`. Ranked NGOs with score, approximate distance, per-component breakdown and explanation. Response says `method: "weighted_scoring"` and `is_trained_model: false`. |
| PUT | `/api/profile/location` | donor, NGO, volunteer | `{lat, lng, address?, city?}`. Exact point stays private; the public document gets a ~1 km rounded point. |
| POST | `/api/assignments/{id}/{action}` | see below | Pickup workflow. |
| GET | `/api/assignments/{id}/details` | people on the pickup | Exact addresses, phones, volunteer info. A volunteer only gets this after accepting. |
| POST | `/api/maintenance/sweep` | cron, header `X-Cron-Secret` | Expire listings, decline their pending requests, send "expiring soon" alerts. Disabled (503) unless `CRON_SECRET` is set. |

### Pickup actions
| Action | Who | From → to |
|---|---|---|
| `accept` | any verified volunteer | open → assigned (first to commit wins; others get 409) |
| `pickup` | the assigned volunteer | assigned → picked_up |
| `deliver` | the assigned volunteer | picked_up → delivered |
| `withdraw` | the assigned volunteer | assigned → open |
| `receive` | the requesting NGO | delivered → **completed** (impact recorded) |
| `self-pickup` | the requesting NGO | open → awaiting_handover (NGO collects itself) |
| `handover` | the donor | awaiting_handover → **completed** (consumers and NGO self-pickup) |

NGO requests start `open` (volunteer mode) when approved. Consumer reservations start `awaiting_handover`. A requester can cancel only before the food is picked up.

### Matching score
`score = 30% distance + 25% food-category fit + 20% capacity + 15% pickup hours + 10% reliability`, each 0..1, normalised and scaled to 0..100.
Distance counts as 0 if the NGO couldn't arrive 15 min before expiry (20 km/h assumed). Missing NGO data scores a neutral 0.5 (distance 0.4, pickup hours 0.6). Reliability is `(completed+1)/(accepted+2)`. This is a rule-based score, not a trained model. Inputs are rounded public locations, so distances are approximate.

### Notifications written (and pushed if the person enabled push)
request received/approved/declined/cancelled, matching donation (score 60+, within reach, top 5), pickup open near you, volunteer assigned, food picked up, delivered (please confirm), donation completed, handover confirmed, volunteer withdrew, pickup cancelled, expiring soon, listing expired.

## Phase 4 endpoints (AI)
| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/api/ai/predict-surplus` | verified donor | `{meals_prepared, food_category, date?}`. Returns `predicted_surplus_meals`, `expected_unsold_meals`, a cautious `recommended_listing_quantity`, an 80% `interval_80`, `confidence`, `explanation` and a `data_basis` block (days of your history used, weather source, model version, whether it was trained on synthetic data). Uses only history **before** the target date. |
| POST | `/api/ai/predict-demand` | verified NGO, donor, admin | `{days (1-7), location?, categories?}`. Location defaults to your city. Returns a per-day, per-category horizon, `most_requested_categories`, `total_servings_expected`, `trend_vs_last_week`, and `data_basis` (cold-start categories, whether the model beats a simple baseline). |
| POST | `/api/ai/predict-waste-risk` | owning donor | `{listing_id}`. Rule-based low/medium/high with a 0-100 score, factor breakdown and explanation. Always `method: "rule_based"`, `is_trained_model: false`; a `trained_model` block appears only if a classifier was activated. |
| GET | `/api/ai/model-status` | any verified user | Every model: active version, trained_at, selected algorithm, `data_basis` (synthetic / mixed / real), test metrics, `beats_baseline`, and `status` (`ready`, `needs_retrain`, `not_trained`, `rule_based`). |
| POST | `/api/ai/recommend-ngos` | owning donor | (Phase 3) weighted scoring, labelled not-a-trained-model. |
| POST | `/api/history/restaurant-day` | verified donor | `{date, food_category, meals_prepared, meals_sold, meals_donated, meals_discounted, meals_expired}`. Validated (sold + donated + discounted + expired <= prepared; no future dates; at most 120 days back). Same date again updates it. Weather is attached automatically and marked as estimated. |

If the saved models were made with a different scikit-learn than yours, the three prediction endpoints return **503** with the exact command to rebuild them: `python -m ai_engine.training.train_all`.

## Phase 5 endpoints (admin and reports)
All `/api/admin/*` routes require an **admin** account and are checked on the server (the frontend menu is only a convenience). Every state-changing action writes an entry to the `admin_actions` audit log.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/admin/overview` | counts: users by role, pending verifications, open reports, live listings, open pickups, completed donations |
| GET | `/api/admin/verifications?status=pending\|rejected\|approved` | donors/NGOs with their evidence (address, registration number, website, map location) |
| POST | `/api/admin/verifications/{uid}` | `{action: approve\|reject, note?}`. Updates the login claim, profile and role document, notifies the person |
| GET | `/api/admin/users?role&status&q` | search accounts |
| POST | `/api/admin/users/{uid}/status` | `{action: suspend\|reactivate, reason}`. Suspending disables sign-in, revokes sessions, and for a donor removes their live listings. Admins can't be suspended here |
| GET | `/api/admin/listings?status&q` | monitor listings |
| POST | `/api/admin/listings/{id}/remove` | `{reason}`. Status becomes `removed`; open requests and pickups are cancelled and everyone is notified |
| GET | `/api/admin/pickups` | recent pickups with `stuck` flags (open > 3 h, assigned > 6 h, picked up > 12 h, delivered or awaiting handover > 24 h) |
| GET | `/api/admin/reports?status=open\|resolved\|dismissed` | reports with a summary of what they're about |
| POST | `/api/admin/reports/{id}` | `{action: resolve\|dismiss, note?}`. The reporter is notified |
| GET | `/api/admin/signals` | rule-based suspicious-activity signals (see below) |
| GET | `/api/admin/analytics?refresh=true` | platform-wide sustainability analytics (cached 5 min) |
| GET | `/api/admin/audit` | last 100 admin actions |
| POST | `/api/reports` | any verified user: `{target_type: listing\|user\|request, target_id, category: food_safety\|complaint\|suspicious_activity\|other, details (10-2000 chars)}`. One open report per person per target |

### Suspicious-activity signals (transparent rules, not accusations)
Frequent listing cancellations (5+ in 7 days; 10+ = high), listing bursts (15+ in 24 h), frequent request cancellations (5+ in 7 days), repeated reports (2+ different reporters with open reports about one account; 3+ = high), unusually large live listings (2,000+ servings or 1,000+ kg). They are prompts for a human to look, not proof of anything.

### Analytics definitions
Counted only from **confirmed completed pickups** (`impact_records`). "Active" donors/NGOs = at least one completed donation in the last 90 days (all-time counts are shown too). "Estimated food waste prevented" equals kilograms rescued and **assumes the food would otherwise have been thrown away**; it is labelled an estimate and is not an independently verified measurement. Donors and NGOs see their own numbers computed live from their own `impact_records`.

## Phase 6 changes
| Change | Details |
|---|---|
| `POST /api/auth/register` | requires `accept_terms: true` (422 otherwise); stores the accepted `terms_version` and time |
| `GET /api/account/export` | everything stored about you as JSON (no push tokens). Rate limited to 6 a minute |
| `POST /api/account/delete` | body `{"confirm": "DELETE"}`. Refused with 409 while you have live listings, open requests or accepted pickups. Deletes your profile, private details, notifications, recorded history and sign-in; replaces your name on shared records with "Deleted account". Admins can't use it. 3 a minute |
| `GET /api/listings` | new `limit` (1-60, default 30). Results come from a shared 60-second cache that is cleared whenever stock or status changes |
| `GET /api/public/stats` | now uses aggregation queries; `active_donors` and `active_ngos` mean **verified** organisations. Cacheable for 60 seconds |
| All `/api/*` responses | `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`; HSTS in production; gzip over 1 KB |
| `POST /api/maintenance/sweep` | also deletes notifications older than 45 days |
