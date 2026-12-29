# Deployment guide (free tier)

```
Browser ──> Vercel (React site) ──> Render (FastAPI API) ──> Firebase (Auth, Firestore, Push)
                 │                        └──> Open-Meteo (weather)
                 └──> OpenStreetMap tiles, Nominatim (address search), OSRM (routes)
```
Everything below can run at no cost, **within the limits in the next section**. Read them: some free plans are not allowed for commercial use.

## 1. Free-tier limits (checked December 2026: re-check before launch, they change)
| Service | What the free plan gives | What it means for FoodBridge |
|---|---|---|
| **Firebase Spark: Firestore** | 1 GiB stored, 50,000 reads / 20,000 writes / 20,000 deletes **per day**, 10 GiB/month egress. A `count()`/`sum()` aggregation costs about 1 read per 1,000 documents. Security-rule `get()` calls also count as reads | The first thing to run out under real traffic. See "What breaks first" below |
| **Firebase Spark: Auth, Cloud Messaging** | Free for email/password, Google sign-in and push | No limits you'll hit early. Cloud Storage and Cloud Functions need the paid Blaze plan, so FoodBridge uses neither |
| **Render free web service** | Sleeps after ~15 minutes without traffic, ~1 minute to wake. 750 instance hours/month. Filesystem is **ephemeral** (anything written while running is lost). Small CPU and 512 MB RAM | First request after idle is slow. Models are trained at build time; retraining output must be committed to the repo, not written at runtime |
| **Vercel Hobby** | Free, but **for non-commercial, personal use only** | Fine for a portfolio or academic project. A commercial launch needs a paid plan or another host |
| **Open-Meteo** | Free API for **non-commercial use** (about 10,000 calls/day), attribution required | Same limit. Commercial use needs their paid plan or a self-hosted instance |
| **Nominatim, OSM tiles, OSRM demo server** | Shared public services: roughly 1 request/second for Nominatim, light use only, attribution | The app throttles and caches, but move to your own instance or a paid provider before heavy traffic |

### What breaks first
1. **Firestore reads (50k/day).** Mitigations already built: a 60-second shared cache of live listings (cleared on every change), 30 results per page, aggregation queries for the landing-page numbers, old notifications deleted after 45 days by the sweep job. Rough budget: with ~20 live listings, browsing costs at most ~29,000 reads/day however many people browse; each dashboard page load adds one read per document it shows. Watch **Firebase console, Usage** weekly.
2. **Cold starts on Render.** The first request after 15 idle minutes takes about a minute. A GitHub cron that calls the sweep endpoint every 15 minutes (section 6) also keeps the service awake; one always-on free service uses ~744 of the 750 free hours a month.
3. **Memory on Render (512 MB).** The API loads pandas and scikit-learn the first time an AI endpoint is used. If Render shows out-of-memory restarts, upgrade the instance or move AI endpoints elsewhere.

## 2. Part A: Firebase production project
Keep **dev** and **prod** separate so testing never touches real data.
1. Firebase console, **Add project** (e.g. `foodbridge-prod`), stay on Spark.
2. **Authentication**: enable Email/Password and Google.
3. **Firestore Database**: create in production mode, region **asia-south1 (Mumbai)** (data stays in India; this can't be changed later).
4. **Project settings, Your apps, Web**: register an app and keep the config values for Part C.
5. **Project settings, Service accounts, Generate new private key** for the backend (Part B). Never commit it.
6. Copy `.firebaserc.example` to `.firebaserc` and set `"prod"` to this project's ID.
7. Publish rules and indexes:
   ```powershell
   firebase deploy --only firestore --project prod
   ```
   (or paste `database/firestore.rules` into Firestore, Rules, Publish). **Phase 6 changed the rules: republish them everywhere.**
8. Optional, for push: **Project settings, Cloud Messaging, Web Push certificates, Generate key pair** and keep the key for `VITE_FIREBASE_VAPID_KEY`.

## 3. Part B: API on Render
1. Push the repository to GitHub (never commit `.env` files or keys; `.gitignore` already excludes them).
2. Render: **New, Blueprint**, choose the repo. `render.yaml` defines the service (build installs packages and **trains the AI models for Render's Python**, start uses `--proxy-headers` so rate limits see real visitor IPs).
3. In the service's **Environment** tab set:
   | Variable | Value |
   |---|---|
   | `FIREBASE_PROJECT_ID` | the prod project ID |
   | `FIREBASE_CREDENTIALS_JSON` | the **entire** service-account JSON (one paste) |
   | `CORS_ORIGINS` | your site URL(s), e.g. `https://foodbridge.vercel.app` (set after Part C; comma-separate several) |
   | `CRON_SECRET` | generated for you; copy it for Part F |
4. Deploy. Check `https://<your-service>.onrender.com/health` returns `{"status":"ok"}`. API docs (`/docs`) are disabled in production by design.

## 4. Part C: Website on Vercel
1. Vercel: **Add New, Project**, import the repo, set **Root Directory** to `frontend` (framework: Vite; build `npm run build`; output `dist`).
2. Environment variables (from your Firebase web app and Render): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_VAPID_KEY` (optional), `VITE_API_BASE_URL` (the Render URL), and the legal values `VITE_OPERATOR_NAME`, `VITE_CONTACT_EMAIL`, `VITE_GOVERNING_LAW`.
3. Deploy. `frontend/vercel.json` adds single-page-app routing, security headers, long caching for built files, and a **report-only** Content-Security-Policy (it logs violations in the browser console without blocking anything; tune it, then rename the header to `Content-Security-Policy` to enforce).

## 5. Part D: connect them
- Render `CORS_ORIGINS` must contain the exact Vercel URL (no trailing slash), then redeploy.
- Firebase console, **Authentication, Settings, Authorized domains**: add your Vercel domain (and any custom domain). Without this, Google sign-in popups fail.
- Create the first admin: from `backend/` with prod credentials (`FIREBASE_CREDENTIALS_PATH` pointing at the prod key file), after signing up once on the live site:
  `python -m scripts.create_admin you@example.com "Your Name"`.

## 6. Part E: scheduled jobs (GitHub Actions secrets)
Repository, **Settings, Secrets and variables, Actions**: add `BACKEND_URL` (the Render URL) and `CRON_SECRET`. `.github/workflows/expiry-sweep.yml` then runs every 15 minutes to expire listings, send "expiring soon" alerts and delete notifications older than 45 days. Optional `retrain.yml` needs `FIREBASE_CREDENTIALS_JSON` and `FIREBASE_PROJECT_ID`; it produces candidate models as a downloadable artifact, and nothing changes in production until you commit and deploy them.

## 7. Post-deploy smoke test (about 15 minutes)
| # | Check | Expect |
|---|---|---|
| 1 | Open the site | landing page; footer links to Privacy and Terms; no red errors in the browser console (F12) |
| 2 | Sign up as a consumer | consent box is required; you land in the app |
| 3 | `GET <api>/health` | `{"status":"ok"}` |
| 4 | Sign in with Google | works (if not, the Vercel domain isn't in Firebase authorized domains) |
| 5 | Register a donor, approve it as admin, publish a listing | listing appears for an NGO |
| 6 | Request, approve, volunteer accept, deliver, confirm | request shows Completed; landing page totals update within ~5 minutes |
| 7 | Account, Download my data | a JSON file downloads |
| 8 | Wait 20 minutes, reload | first load is slow (cold start), then normal |
| 9 | Firebase console, Usage | reads and writes are far below the daily limits |

### If the Vercel build fails
Vercel runs `tsc -b && vite build`, so any TypeScript error stops the deploy even though `npm run dev` works. **Always run `cd frontend && npm run build` on your own machine before pushing.** If a build fails, the red lines name the file and line; send them to whoever maintains the code.

### If sign-in or registration fails after deploying
Open `https://<your-site>/login?debug=1` and `https://<your-api>/health/config`, and follow `docs/troubleshooting_auth.md`. The two usual causes are the website and the API pointing at **different Firebase projects**, and `create_admin` having been run against the development project.

## 8. Operating it
- **Backups:** managed Firestore exports need the paid plan. On Spark, run `python -m scripts.backup_firestore` from `backend/` now and then; it writes JSON files that contain personal data, so keep them private (the `backups/` folder is git-ignored).
- **Rules and indexes:** `firebase deploy --only firestore --project prod`.
- **Retraining:** run `python -m ai_engine.training.retrain --model surplus` locally with prod credentials, commit any promoted models, and redeploy. Never rely on writing models on Render at runtime.
- **Rotating keys:** generate a new service-account key, update `FIREBASE_CREDENTIALS_JSON` on Render, then delete the old key in Google Cloud.
- **Logs:** Render dashboard, Logs. The API logs errors without personal data.

## 9. Going commercial
Before charging money or running ads: move off Vercel Hobby, get a paid Open-Meteo plan (or self-host), use your own map-tile, geocoding and routing services, move the API off the free Render plan, consider Firebase Blaze (with budget alerts), and have the Terms and Privacy Policy reviewed by a lawyer.
