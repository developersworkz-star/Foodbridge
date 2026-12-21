# Security review (Phase 6)

I reviewed my own design for ways a user could break or abuse it. This is a code review and a test suite, **not** a penetration test by an independent party.

## Findings and fixes
| # | Severity | Problem | Fix |
|---|---|---|---|
| 1 | High | A verified donor could write a listing straight to Firestore (the rules allowed it) with fields missing, which crashed the browse endpoint for **everyone** | Rules now deny **all** client writes to listings (the backend validates and writes them). The backend also skips any unreadable listing instead of failing |
| 2 | High | NGO profile fields (capacity, categories, hours) were editable with no type checks; one bad value could crash matching for **every** NGO | Rules type-check and size-limit those fields; the matching engine coerces every field and skips a bad profile instead of failing |
| 3 | Medium | Reports could be created directly in Firestore, bypassing target checks, duplicate prevention and rate limits (spam) | Reports are now created only through the backend |
| 4 | Medium | The landing-page numbers scanned up to 5,000 documents per refresh, which a steady trickle of visitors could turn into the whole free daily read quota | Now uses count/sum aggregation queries (about 1 read per 1,000 documents) |
| 5 | Medium | Every browse re-read up to 300 listings, so normal traffic could exhaust the free quota | Shared 60-second cache (cleared on every change), 30 results per page, response compression |
| 6 | Medium | Behind a hosting proxy, per-IP rate limits would see one IP for all visitors and throttle everyone together | Start command uses `--proxy-headers` |
| 7 | Low | No security headers | API sends `nosniff`, `X-Frame-Options: DENY`, `no-referrer`, `no-store` for API responses and HSTS in production; the site sets headers via `vercel.json`, plus a report-only CSP |
| 8 | Low | No consent record, data export or deletion | Consent is required and stored with a version; Account has Download my data and Delete my account |
| 9 | Info | CORS did not allow `PUT`, so saving a location failed with a misleading message | Fixed earlier; a regression test now checks the preflight |

## Controls in place
- **Authentication:** Firebase ID tokens verified on every API call; roles and verification come from custom claims set only by the server.
- **Authorization:** every route has a server-side role check. A test calls **every** route anonymously (must be 401) and every admin route as a consumer (must be 403).
- **Database:** Firestore rules default-deny; transactional collections are backend-only; private details (exact addresses, phones) live in separate documents readable only by their owner and admins; rules tests cover every collection.
- **Input validation:** Pydantic schemas with bounds on every endpoint; IDs in URLs match a strict pattern; images must be WebP/JPEG data URLs under a size cap (SVG is rejected).
- **No injection surface found:** no raw HTML rendering, `eval`, `pickle.load`, shell calls or string-built queries in the code (checked by search). Every external link opens with `rel="noopener noreferrer"`; the admin website link always gets an `https://` prefix, so `javascript:` links can't be used.
- **Outbound calls from the server:** only Open-Meteo (fixed hosts), so there is no user-controlled request target.
- **Abuse limits:** rate limits per IP (stricter on writes), one request per person per listing, one open report per person per target, listings capped at 72 hours and 5,000 kg.
- **Accountability:** every admin action is written to an audit log.
- **Secrets:** the service-account key and `.env` files are git-ignored; the browser only ever gets the public Firebase web config.
- **Privacy by design:** exact locations are never public (rounded to ~1 km), the volunteer sees addresses only after accepting, and users can export or delete their data.

## Known gaps (not fixed, you should decide)
- **Suspension is not instant everywhere.** An already-issued sign-in token can stay valid up to an hour on servers other than the one that handled the suspension. (On a single Render instance it takes effect immediately.)
- **The CSP is report-only.** It needs tuning against your real deployment before enforcing.
- **No two-factor for admins.** Use Google sign-in with 2-step verification on admin accounts.
- **Uploaded photos are not scanned.** The browser re-encodes them and the server checks type and size, but there is no malware or content scan.
- **Public map services are shared.** Heavy use may be throttled or blocked (see the deployment guide).
- **Data at rest** uses Google's default encryption, not customer-managed keys.
- **Not independently tested.** Consider a professional security review before handling real users' data at scale.

## Reporting a vulnerability
Add a contact address (the legal pages use `VITE_CONTACT_EMAIL`) and say how you want issues reported.
