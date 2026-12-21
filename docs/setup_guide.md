# Setup guide (free Spark plan, no credit card)

## 1. Create the Firebase project
1. Go to https://console.firebase.google.com → **Add project** (name it e.g. `foodbridge-dev`). Skip Google Analytics.
2. Keep the **Spark (free)** plan. Do not click "Upgrade".
3. **Build → Authentication → Get started** → enable **Email/Password** and **Google**.
4. **Build → Firestore Database → Create database** → production mode → pick a region near you (e.g. `asia-south1` Mumbai).
5. Do **not** open Cloud Storage. It needs the Blaze plan since Feb 2026. FoodBridge stores images in Firestore instead.
6. **Project settings → General → Your apps → Web (`</>`)** → register app → copy the config into `frontend/.env`.
7. **Project settings → Cloud Messaging → Web Push certificates → Generate key pair** → put it in `VITE_FIREBASE_VAPID_KEY`.
8. **Project settings → Service accounts → Generate new private key.** Save as `backend/serviceAccountKey.json` (git-ignored). Never put this in the frontend.

## 2. Configure
```bash
cp frontend/.env.example frontend/.env        # fill VITE_FIREBASE_* values
cp .env.example backend/.env                  # fill FIREBASE_PROJECT_ID + FIREBASE_CREDENTIALS_PATH
```
Copy `.firebaserc.example` to `.firebaserc` and put your project ID in `default` (the zip deliberately doesn't ship a `.firebaserc`, so updating never overwrites yours).

## 3. Deploy rules and indexes
```bash
npm i -g firebase-tools && firebase login
firebase deploy --only firestore       # rules + indexes (works on Spark)
```
(`storage.rules` is intentionally not deployed on Spark.)

## 4. Run locally
```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000        # http://localhost:8000/docs

# frontend (new terminal)
cd frontend && npm install && npm run dev        # http://localhost:5173
```

## 5. Create the first admin
Sign up once in the app (any role), then:
```bash
cd backend && python -m scripts.create_admin you@example.com "Your Name"
```
Sign out and in again to pick up the new claim.

## 6. Verify Phase 1
| Check | How | Expected |
|---|---|---|
| Landing page | open `/` | all sections render; stats labelled **Demo figures**; light/dark toggle works |
| Backend tests | `cd backend && pytest` | schema + guard tests pass |
| Rules tests | `npm --prefix database/rules_tests i` then `firebase emulators:exec --only firestore "npm --prefix database/rules_tests test"` | all pass (needs Java for the emulator) |
| Consumer signup | `/register` → Consumer | lands on `/app`, "Verification: Not required" |
| Donor signup | `/register` → Donor | `/app` shows "Waiting for admin review" |
| Role escalation | in browser console try updating own `users/{uid}.role` | permission denied |
| Admin signup blocked | POST `/api/auth/register` with `role: "admin"` | 422 |

## Optional: local emulators (no real project needed)
```bash
firebase emulators:start --only auth,firestore
# frontend/.env:  VITE_USE_EMULATORS=true
# backend/.env:   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080  FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
```

## Free-tier notes
- Spark: Firestore 1 GiB storage, 50K reads / 20K writes per day; Auth free for standard methods.
- Render's free web service sleeps when idle, so the first request after a pause is slow.
- Cloud Functions and Cloud Storage need Blaze, so neither is used.


## Phase 2: test it end to end
Phase 2 needs **verified** donor and NGO accounts. The admin dashboard comes in Phase 5, so approve them from the terminal (backend venv active, in `backend/`):
```bash
python -m scripts.verify_user donor@example.com
python -m scripts.verify_user ngo@example.com
```
The banner on their dashboard disappears within a few seconds, no re-login needed.

| # | Do this | Expect |
|---|---|---|
| 1 | `cd backend && pytest` | all tests pass (schema, guards, reservation rules) |
| 2 | Donor: **New listing** (free, 20 servings, expiry in 3 h, photo) | redirected to *My listings* with an *Available* card and a live countdown |
| 3 | NGO: **Find food**, open the listing, request 8 servings | toast "Request sent"; appears in *My requests* as *Waiting for donor* |
| 4 | Donor: bell shows 1 notification; **Requests → Approve** | NGO sees *Approved*; **Pickup details** shows the address and phone |
| 5 | Second NGO requests 15 servings, donor approves | error "Only 12 servings left" (no overselling) |
| 6 | NGO cancels the approved request | stock returns; donor's listing shows fewer reserved |
| 7 | Donor: new **Discounted** listing (e.g. ₹30/serving). Consumer: **Discover**, reserve 2 | instant reservation with a ₹60 total, pickup details available |
| 8 | Consumer search: free listings | not shown (consumers only see discounted food) |
| 9 | Donor: cancel a listing with no reservations | disappears from NGO browse |

No new Firestore indexes are needed for Phase 2.


## Phase 3: new setup
1. **Backend:** `pip install -r requirements.txt` (adds `tzdata`, which Windows needs for time zones; without it matching fails). Optional in `backend/.env`: `CRON_SECRET=<long random string>`, `LOCAL_TIMEZONE=Asia/Kolkata`.
2. **Frontend:** no new packages. Optional push: put the VAPID key in `frontend/.env` as `VITE_FIREBASE_VAPID_KEY` (Firebase console, Project settings, Cloud Messaging, Web Push certificates, Generate key pair) and restart `npm run dev`.
3. **No Firestore rules or indexes to redeploy.**
4. **No new API keys.** The map uses OpenStreetMap tiles, Nominatim (address search) and OSRM (routes), all free and keyless. They are shared public services: keep usage light, and move to your own instance or a paid provider before heavy traffic.
5. Optional expiry alerts: add GitHub secrets `BACKEND_URL` and `CRON_SECRET`; `.github/workflows/expiry-sweep.yml` then calls the sweep every 15 minutes.

### Phase 3 test plan (use 4 accounts: donor, NGO, volunteer, consumer; private windows help)
| # | Do this | Expect |
|---|---|---|
| 1 | `cd backend && pytest` | about 63 tests pass |
| 2 | NGO: **Organisation**, set pickup hours, then **Find on map**, **Yes, save this location** | "Location saved" |
| 3 | Volunteer: **Availability**, tick days, find and save a location (same city) | "Location saved" |
| 4 | Donor: **New listing**, **Locate on map**, publish | listing created |
| 5 | NGO: bell | "Matching donation available" with a reason (needs a close location and score 60+) |
| 6 | NGO: **Find food** | "Recommended for you" tab shows a % match and reason |
| 7 | Donor: **My listings**, **Suggested NGOs** | ranked NGOs with scores and a rule-based disclaimer |
| 8 | NGO or consumer: **Map** | pins, radius slider, search, **Route estimate** works |
| 9 | NGO requests; donor approves | volunteer gets "New pickup near you"; NGO card shows "Looking for a volunteer" |
| 10 | Volunteer: **Pickups**, **Accept** | exact addresses, phones and a route map appear |
| 11 | Volunteer: **Confirm pickup**, then **Confirm delivery** | NGO and donor are notified at each step |
| 12 | NGO: **My requests**, **Confirm received** | request shows Completed; donor overview counts a successful pickup |
| 13 | Landing page (signed out) | stats now show real totals and drop the "Demo" label |
| 14 | Another NGO request: click **We'll collect it ourselves**; donor clicks **Mark handed over** | completes without a volunteer |
| 15 | Consumer reserves a discounted listing; donor clicks **Mark handed over** | completes |


## Phase 4: AI setup (required once)
1. **Backend:** `pip install -r requirements.txt` (nothing new).
2. **Build the models for YOUR machine** (about a minute). From the project folder (the one containing `backend`, `frontend`, `ai_engine`), with the backend venv active:
   ```powershell
   cd C:\Users\heman\OneDrive\Desktop\web\foodbridge
   python -m ai_engine.training.train_all
   ```
   Expected output: three lines (surplus, demand, waste risk) and "All training data here is SYNTHETIC." The zip ships models saved with a newer scikit-learn than the pinned one, so without this step `/api/ai/predict-*` returns a clear 503.
3. **No new API keys.** Weather comes from Open-Meteo (free, keyless, non-commercial use; see `ai_engine/datasets/DATA_SOURCES.md`).
4. **No Firestore rules or indexes to redeploy.**
5. Optional: `.github/workflows/retrain.yml` for scheduled retraining checks (needs a `FIREBASE_CREDENTIALS_JSON` repository secret).

### Phase 4 test plan
| # | Do this | Expect |
|---|---|---|
| 1 | `cd backend && pytest` (and `pytest ../ai_engine/tests` from `backend`) | all pass (inference tests are skipped, not failed, if step 2 above wasn't done) |
| 2 | http://localhost:8000/docs | `/api/ai/predict-surplus`, `predict-demand`, `predict-waste-risk`, `model-status`, `/api/history/restaurant-day` |
| 3 | Donor: **Insights** | an amber banner saying forecasts use synthetic data; a "How many will be left over today?" card |
| 4 | Enter 200 prepared, click **Forecast** | expected left over, a cautious amount to list, a confidence pill, "Trained on synthetic data", "fewer than 7 recorded days" |
| 5 | Record 7+ days (**Record a day**) | rows appear in the table; the forecast's "recorded day(s)" count rises and the cold-start pill disappears |
| 6 | **Start a listing with this** | the new-listing form opens with servings and category filled in |
| 7 | Donor: **My listings**, **Check waste risk** | a low/medium/high pill with "Rule-based score, not machine learning" and the top factors |
| 8 | NGO (with a city saved in Organisation): **Demand outlook** | two charts, a 7-day total, "Trained on synthetic data" and a note that the model isn't clearly better than a simple average |
| 9 | Bottom of either page: "How these predictions are made" | three models with status, data basis and test error |


## Phase 5: admin console
1. **Nothing new to install or deploy** (no packages, keys, rules or indexes).
2. **Make your admin account.** Sign up normally in the app (choose Consumer), then from the `backend` folder with the venv active:
   ```powershell
   python -m scripts.create_admin you@example.com "Your Name"
   ```
   Sign out and back in. You land on **Admin overview**. (Admins can't self-register.)
3. After this, approve donors and NGOs from **Verifications** instead of `verify_user.py`.

### Phase 5 test plan
| # | Do this | Expect |
|---|---|---|
| 1 | `cd backend && pytest` | all pass, including analytics and signals tests |
| 2 | Admin: **Overview** | cards for pending verifications, open reports, live listings, open pickups, users |
| 3 | Register a new donor (fill the optional registration number), then Admin: **Verifications** | the donor appears with address and evidence; with none given you see a yellow "nothing to cross-check" note |
| 4 | **Approve** | toast; the donor's yellow banner disappears within seconds; they get a notification; **Overview** audit list shows "verification approved" |
| 5 | Reject another test donor with a reason | they get "Verification not approved" with your reason |
| 6 | As a consumer/NGO open a listing, click **Report this listing**, choose Food safety | toast "Thanks. An admin will review" |
| 7 | Admin: **Reports** | the report with a summary of the listing. Try **Remove the listing**, then **Resolve** | listing disappears from discovery; the donor and any requesters are notified; the reporter is told the outcome |
| 8 | Admin: **Users**, suspend a test consumer | they're signed out and can't sign in; **Reactivate** restores them |
| 9 | Admin: **Pickups** | recent pickups; ones stuck too long are flagged red |
| 10 | Admin: **Suspicious activity** | usually empty ("Nothing unusual") with a disclaimer; cancel 5+ test listings in a week to see a flag |
| 11 | Complete a pickup (Phase 3 flow), then Admin: **Analytics** | totals, monthly bars, categories and locations; "waste prevented" labelled as an estimate |
| 12 | Donor and NGO: **Impact** | their own totals and charts |


## Phase 6: what to do after updating
1. **Frontend:** run `npm install` (a test library was added), then `npm test` and `npm run build`.
2. **Backend:** `pip install -r requirements.txt` (nothing new) and restart.
3. **Republish the Firestore rules** (they changed): Firebase console, Firestore, Rules, paste `database/firestore.rules`, Publish. The app still works without this, but the security fixes only take effect once the new rules are live.
4. **Legal pages:** add to `frontend/.env`, then restart `npm run dev`:
   ```
   VITE_OPERATOR_NAME=Your name or organisation
   VITE_CONTACT_EMAIL=you@example.com
   VITE_GOVERNING_LAW=the laws of India; courts at Vijayawada
   ```
   Until these are set, the Privacy and Terms pages show a yellow warning.
5. **Existing accounts** don't have a stored consent record; only new sign-ups do.

### Phase 6 test plan
| # | Do this | Expect |
|---|---|---|
| 1 | `cd frontend && npm test` | `21 passed` across 5 files |
| 2 | `cd backend && pytest` | everything passes (about 116 functions, some skipped if the AI models weren't built) |
| 3 | `npm run build` | finishes with several separate files (react, firebase, charts, maps) instead of one huge one |
| 4 | Open `/privacy` and `/terms` | full documents, contents list, warning only if the three `.env` values are missing |
| 5 | Sign up without ticking the box | blocked; ticking it works |
| 6 | Account, **Download my data** | JSON file downloads |
| 7 | Account, **Delete my account** with an open request | refused, saying what to finish first |
| 8 | Network tab on the landing page | no chart or map files downloaded until you open those pages |
