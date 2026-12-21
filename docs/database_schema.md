# Firestore schema (implemented: users, businesses, ngos, volunteers, food_listings, food_requests, notifications; rules for all)
All docs: `created_at`, `updated_at`. IDs are auth UIDs for users/profiles, auto-IDs otherwise.

| Collection | Notes |
|---|---|
| `users/{uid}` | role, name, email, phone, status, verified, verification_status, organization_name, fcm_tokens[]. Client may update only name/phone/fcm_tokens. |
| `businesses/{uid}` | public: name, type, verification_status. `private/details`: address, city, phone, geo. |
| `ngos/{uid}` | public: name, type, categories_accepted[], fulfilment_rate, verification_status. `private/details`. |
| `volunteers/{uid}` | availability[], completed_count. Owner/admin read only. |
| `food_listings/{id}` | Phase 2. Rules + indexes already in place. Subcollections `media`, `private`. |
| `food_requests`, `pickup_assignments`, `delivery_tracking`, `notifications`, `impact_records`, `reports` | Rules in place; backend-written (except report create, notification read flag). |
| `restaurant_history`, `demand_history`, `food_listing_history`, `food_request_history`, `weather_history`, `model_training_metadata` | Phase 4. Rules in place; backend-written only. |

Listing state machine: available → requested → accepted/reserved → pickup_assigned → picked_up → delivered → completed; expired/cancelled terminal.


## Phase 2 documents
**`food_listings/{id}`** (written by the backend): donor_id, donor_name, name, category, description, quantity_kg, quantity_reserved, servings, servings_reserved, prepared_at, expiry_time, storage, allergens[], price_per_serving_inr (0 = free), thumb (small data-URL image), has_image, city, status, request_count, source ("real"), timestamps.
- `private/pickup`: address, notes (backend serves it only to the approved requester/donor).
- `media/main`: full-size compressed image `{data}` (stored in Firestore because Cloud Storage needs the paid plan).

**`food_requests/{listingId}_{requesterId}`**: one request per requester per listing. listing_id, listing_name, donor_id, donor_name, requester_id, requester_role, requester_name, servings, quantity_kg, price_per_serving_inr, total_price_inr, note, status, auto_approved, timestamps.

**`notifications/{id}`**: user_id, type, title, body, read, data{request_id, listing_id}, created_at. In-app fallback; push comes in Phase 3.

Reads by the browser use equality filters on `donor_id` / `requester_id` / `user_id` only, so no composite indexes are required. Public discovery goes through `GET /api/listings` because the security rules can't prove a client-side "unexpired" query is safe.


## Phase 3 additions
**Locations.** Public documents (`businesses`, `ngos`, `volunteers`, `food_listings`) carry `geo_public {lat,lng}` rounded to 2 decimals (~1.1 km). Exact coordinates live only in private data: `businesses|ngos/{id}/private/details.geo`, `food_listings/{id}/private/pickup.geo`, and `volunteers/{id}.geo` (owner-only document).

**`ngos/{id}`** also holds `pickup_windows [{start,end}]`, `requests_accepted`, `requests_completed` (reliability counters, backend-written).

**`pickup_assignments/{requestId}`** (one per approved request; backend-written): request_id, listing_id/name, category, servings, quantity_kg, donor and requester ids/names, `participants[]`, `mode` (volunteer|self), `status`, `volunteer_id/name`, `pickup_geo`/`dropoff_geo` (coarse), `pickup_area`, `expiry_time`. Any volunteer may read `open` assignments, so they contain **no exact addresses**; those come from the details endpoint.

**`delivery_tracking/{requestId}`**: `participants[]`, `status`, `events[{status, at, by, action}]`.

**`food_requests`** gain `fulfilment_status` and `fulfilment_mode` (mirrors of the assignment) and move to `completed` when the pickup completes.

**`impact_records/{requestId}`**: donor_id, ngo_id (recipient), recipient_role, kg, servings, category, month, price_total_inr, source "real". Created when a pickup completes; these feed the landing-page totals and donor/NGO stats.

**Listing/request/assignment status model.** Listing: available, reserved, expired, cancelled. Request: pending, accepted, rejected, cancelled, completed. Assignment: open, assigned, picked_up, delivered, awaiting_handover, completed, cancelled. (The spec's single listing-status list is split this way because one listing can have several partial requests at different stages.)

No Firestore rules or indexes changed in Phase 3.


## Phase 4 additions: history collections (backend-written, owner-readable)
All carry `source: "real"` and `validated`. Only validated real rows feed retraining.
- **`restaurant_history/{uid}_{date}`**: owner_id, restaurant_id, restaurant_type, date, day_of_week, food_category, meals_prepared / sold / donated / discounted / expired, surplus_meals, temp_c, rainfall_mm (fetched from Open-Meteo and listed in `estimated_fields`), `recorded_fields`, weather_source.
- **`demand_history/{requestId}`**: owner_id (requester), requester_role, location_id (the listing's city), food_category, date, requested_servings, fulfilled_servings (set on completion). `validated` only when the city is known.
- **`food_listing_history/{listingId}`**: risk snapshot at publish (quantity, hours to expiry, nearest NGO km, NGOs within 10 km, fulfilment rate, local demand), then `outcome`, `servings_reserved`, `unclaimed_fraction` when the listing ends. `validated` is true only for expired listings; cancelled ones are excluded.
- **`model_training_metadata`**: one record per retraining run (decision, rows, hold-out errors). Admin-readable only.
`weather_history` and `food_request_history` from the original spec are not used: weather is stored on each record, and request history is `demand_history`.
No rules or indexes changed in Phase 4.


## Phase 5 additions
- **`reports/{reporterUid}_{targetType}_{targetId}`** (backend-written): reporter_id/name/role, target_type (listing|user|request), target_id, target_user_id, category, details, status (open|resolved|dismissed), resolution_note, resolved_by, resolved_at, created_at.
- **`admin_actions/{id}`** (backend-written, no client access; read through `GET /api/admin/audit`): admin_id, action, target_type, target_id, note, created_at.
- **`food_listings.status`** gains `removed` (+ `removed_reason`). Removed listings are hidden from discovery by the existing rules.
- **`users`**: `status` may be `suspended`; the Firebase account is also disabled and carries a `suspended` custom claim.
- **Private organisation details** (`businesses|ngos/{uid}/private/details`) gain optional `registration_number` and `website`, entered at sign-up as evidence for admin review. Older accounts won't have them.
- **`impact_records`** now carry `city` (from the listing) so admins can see location-wise activity. Older records show as "Unknown".
No Firestore rules or indexes changed in Phase 5.


## Phase 6 additions
- **`users`**: `terms_version` and `terms_accepted_at` record consent at sign-up.
- **Rules v2:** clients can no longer create, update or delete `food_listings` (or their `media` and `private` documents) or create/update `reports`; profile fields people may still edit are type- and size-checked (`ngos`: numbers or null, lists of at most 10 or 7, description at most 500 characters; `volunteers`; `businesses`; `users.fcm_tokens` at most 10). **Republish the rules after updating.**
- **Deleted accounts:** the profile, role document, private details, notifications and recorded history are removed; `donor_name`, `requester_name`, `volunteer_name` and `reporter_name` on shared records become "Deleted account"; listing photos and pickup details are removed. `impact_records` stay (opaque ids only).
