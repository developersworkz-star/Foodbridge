# Testing

## What exists
| Suite | Where | Count | Run | Needs |
|---|---|---|---|---|
| Backend logic and schemas | `backend/tests` | 116 test functions | `cd backend && pytest` | `pip install -r requirements.txt` |
| API contract and security (auth on every route, roles, CORS, headers) | `backend/tests/test_api_contract.py` | (included above) | same | same |
| AI engine (leakage guards, cleaning, rules, retraining gate) | `ai_engine/tests` | 14 | from the project folder: `python -m pytest ai_engine/tests` | same |
| Inference on the saved models | `backend/tests/test_ai_inference.py` | (included above) | same | models built for your machine: `python -m ai_engine.training.train_all` (skipped, not failed, otherwise) |
| Frontend logic | `frontend/tests` | 21 cases | `cd frontend && npm test` | `npm install` |
| Firestore security rules | `database/rules_tests` | 18 groups (about 90 assertions) | `npm --prefix database/rules_tests install`, then `firebase emulators:exec --only firestore "npm --prefix database/rules_tests test"` | **Java 25 or newer** (current firebase-tools refuses older versions) + firebase-tools |
| Type check and production build | frontend | | `cd frontend && npm run build` | `npm install` |
| CI | `.github/workflows/ci.yml` | 3 jobs | on every push | GitHub |

## What the tests cover
- **Reservations and pickups:** stock can't be oversold; the pickup state machine allows only valid steps by the right person; expiry blocks collection.
- **Matching:** weights, distance/time reachability, missing data, overnight pickup hours, and that a malformed NGO profile can't break everyone's results.
- **AI:** features can't see the row being predicted or future rows (changing them doesn't change a past feature); history on or after the target date is discarded at serving time; the retraining gate only promotes a clearly better model.
- **Analytics and safety signals:** totals, distinct counts, month series (including year boundaries), each rule's thresholds.
- **Security:** every route rejects anonymous calls; every admin route refuses non-admins; unverified organisations can't post; suspended accounts are locked out; CORS allows only your origin and allows `PUT`; security headers are set; account deletion needs the exact word.
- **Privacy:** sign-up refuses without accepting the terms.

## AI model evaluation
Reproduce with `python -m ai_engine.training.train_all`; the full reports are in `ai_engine/evaluation/`. All current numbers are from **synthetic** data (see `docs/ai_pipeline.md`). Re-run them on real data after `retrain.py` has promoted a model.

## What is NOT automatically tested
- Screens and clicks (no browser or component tests); use `docs/qa_checklist.md`.
- Live Firebase, Open-Meteo, OpenStreetMap, push notifications and the Render/Vercel deployment itself.
- Firestore transactions under real concurrency (the logic is unit-tested; the database behaviour is not load-tested).
- Load and performance under real traffic. The free-tier limits in `docs/deployment.md` are estimates.

## Type errors only show up in the build
`npm run dev` doesn't type-check. Run `npm run build` (it runs the TypeScript compiler) before every push; CI and Vercel do the same and fail on any type error.

## When a test fails
Copy the failing test name and the first error lines. Tests that depend on the saved AI models are skipped, not failed, if the models were built with a different scikit-learn; run `train_all` and rerun.
