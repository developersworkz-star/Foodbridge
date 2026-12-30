# Troubleshooting sign-in, sessions and admin (production)

## Start here: two checks that find most problems in two minutes
1. **Open `https://<your-site>/login?debug=1`.** It compares what the website is configured for with what the API is configured for, with a plain-language fix beside every red cross (no secrets are shown). The three rows that matter:
   - *Website's Firebase project* and *API's Firebase project* must be **the same** (`foodbridge-prod`). If not, **every sign-in is rejected**; this is the usual cause of "Your sign-in isn't valid for this site" and of registration failing.
   - *API's Firebase credentials* must be `loaded`. If it says `error`, the detail line says what is wrong with the key or settings.
   - *API allows this website* must be a tick. If not, add the site's address to `CORS_ORIGINS` in Render (no trailing slash).
2. **Open `https://<your-api>/health/config`.** Same facts as raw JSON (`credentials`, `admin_sdk_project_id`, `project_match`, `cors_origins`).

## What each message now means
| You see | It means | Fix |
|---|---|---|
| "Your session has expired. Sign in again." | the token really expired and a refresh didn't help (the site already retries once automatically) | sign out and in |
| "Your sign-in isn't valid for this site. Sign out and sign in again." | the token is for a **different Firebase project** than the API verifies, or is malformed | make Vercel (`VITE_FIREBASE_*`) and Render (`FIREBASE_PROJECT_ID` + `FIREBASE_CREDENTIALS_JSON`) use the **same** project; check the Render logs line `ID token rejected: invalid token: ...` which names both projects |
| "The server couldn't verify your sign-in because it isn't configured correctly" (503) | the API's Firebase settings are wrong. **Not the user's fault** | Render, Environment: fix `FIREBASE_CREDENTIALS_JSON` (the whole key file) and `FIREBASE_PROJECT_ID` (must equal the key's project). `/health/config` shows the exact complaint |
| "Sign-in verification is temporarily unavailable" (503) | the API couldn't download Google's signing certificates | wait and retry; check Render has outbound internet |
| Google: "This website isn't authorised for sign-in yet…" | `auth/unauthorized-domain` | Firebase (the **production** project), Authentication, Settings, Authorized domains: add the site |
| Google: "This site's Firebase API key is invalid…" | Vercel's `VITE_FIREBASE_API_KEY` is wrong or from another project | fix in Vercel and **redeploy** |
| Google: "Sign-in hit an internal error…" | usually `VITE_FIREBASE_AUTH_DOMAIN` isn't `<project>.firebaseapp.com` | fix in Vercel and redeploy |
| Google: "Sign-in failed (auth/…)" | a code we don't have a message for | the code is in the text and in the browser console (`[auth] Google sign-in failed: ...`) |
| "We couldn't open your profile" (permission denied) | the Firestore rules aren't published to the project the site uses | Firebase, Firestore, Rules: paste `database/firestore.rules`, Publish |
| "Your sign-in needs updating" | your role in the database and in your token disagree even after a refresh | press **Refresh my sign-in**; admins: see below |
| Red banner "This site isn't configured correctly" | `VITE_API_BASE_URL` is missing/wrong in the build | Vercel, Environment Variables, set it to the Render address, then **Redeploy** (values are baked in at build time) |

## Why registration needs a Firebase token (and always did)
Sign-up first creates the account in Firebase, then calls `POST /api/auth/register` with that account's Firebase ID token. The token is how the server learns *who* is registering without trusting the browser. There is no separate application session. So a 401 there never meant "log in first"; it meant the server rejected the token it was given, and until now it said so with the wrong message.

## Making an admin in PRODUCTION
`create_admin` changes whichever Firebase project your credentials belong to. **If you ran it with your local `.env`, it made the admin in the development project.**
```powershell
cd backend
.venv\Scripts\Activate.ps1
$env:FIREBASE_CREDENTIALS_PATH = "./prod-firebase-adminsdk.json"
Remove-Item Env:FIREBASE_PROJECT_ID -ErrorAction SilentlyContinue   # or set it to foodbridge-prod
python -m scripts.create_admin you@example.com "Your Name"
```
It prints `Firebase project: ...` and makes you type that ID to confirm. The person must already have signed up **on the live site** (so they exist in the production project). Then they open **Account, Sign-in details, Refresh my sign-in** (or sign out and in). Account shows *Role in the database* and *Role in your sign-in*; both must say admin.

## Environment checklist (production)
| Where | Variable | Value |
|---|---|---|
| Vercel | `VITE_FIREBASE_API_KEY`, `..._AUTH_DOMAIN` (`foodbridge-prod.firebaseapp.com`), `..._PROJECT_ID` (`foodbridge-prod`), `..._STORAGE_BUCKET`, `..._MESSAGING_SENDER_ID`, `..._APP_ID` | **all from the production web app** |
| Vercel | `VITE_API_BASE_URL` | `https://foodbridge-api-r9lv.onrender.com` (no trailing slash) |
| Vercel | `VITE_USE_EMULATORS` | **leave unset** (ignored in production builds anyway) |
| Render | `FIREBASE_CREDENTIALS_JSON` | the **production** key file, whole |
| Render | `FIREBASE_PROJECT_ID` | `foodbridge-prod` (or leave unset; the key decides). If set, it must match the key |
| Render | `CORS_ORIGINS` | `https://foodbridge-kappa-two.vercel.app` |
| Firebase (prod) | Authorized domains | the Vercel domain; Firestore rules published |
After changing any `VITE_` value, redeploy the site; after changing Render variables, it redeploys itself.

## The "inline script" Content-Security-Policy warning
It was not caused by Firebase or Google sign-in. The only inline script was our own light/dark-mode snippet in `index.html`. It now lives in `public/theme-init.js`, so the warning is gone **without** adding `unsafe-inline`. The policy is still report-only.

## After wiping the database
Deleting Firestore data does **not** delete the sign-in accounts. Those accounts keep their role inside the token but have no profile. Registering again now works for them (the server rebuilds the profile). For a completely clean start, also delete the people in Firebase, **Authentication, Users**. Then: sign up on the live site, run `create_admin` with the production key (see "Making an admin in PRODUCTION"), and press **Account, Sign-in details, Refresh my sign-in**.
