# Architecture
React (Vercel) ⇄ Firebase Auth + Firestore (Spark) ⇄ FastAPI (Render free) → AI models (`ai_engine/saved_models`).

- **Identity:** Firebase Auth. Roles (`role`, `verified`) are **custom claims** set only by the backend / admin CLI.
- **Reads:** client reads Firestore directly, gated by `database/firestore.rules`.
- **Writes:** low-risk, owner-scoped writes from the client; everything transactional (requests, quantity reservation, assignments, impact) goes through FastAPI + Firestore transactions. Rules deny client writes to those collections.
- **Images (Spark):** Firebase Storage needs Blaze, so images are compressed client-side and stored in Firestore (`thumb` inside the listing, full image in `food_listings/{id}/media/main`). Swap `uploadService` to move to Storage later.
- **Privacy:** public docs hold coarse info; exact address/phone live in `*/private/*` subdocuments readable only by owner/admin, or served by the backend after approval.
- **Expiry:** enforced at read time (rules) and inside every transaction; no always-on scheduler is assumed.
- **Honesty labels:** history records carry `source: real | synthetic | estimated`; the UI labels demo data.


## Production shape and limits (Phase 6)
Vercel (site) calls Render (API) calls Firebase. The API trains its models at build time, keeps a 60-second cache of live listings, and never writes to its own disk at runtime (Render's free disk is ephemeral). See `docs/deployment.md` for the free-tier limits and `docs/security.md` for the threat review.
