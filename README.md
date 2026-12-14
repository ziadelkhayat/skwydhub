# skwyd hub

skwyd hub: back office, POS, staff apps and multi-brand online ordering for restaurants, running on Supabase.

| Where | What it is |
|---|---|
| `ta/` | The website (React, Vite, Tailwind, Tremor Raw); read `ta/AGENTS.md` first |
| `ta/index.html` | Back office (portal.skwydhub.com): dashboard, menu, inventory, call center, devices, online ordering settings. On admin.skwydhub.com it opens the Skwyd Hub admin (`ta/src/skwyd/admin`): businesses, subscriptions, invoices |
| `ta/pos.html` | POS web app (Tremor); dev.pos.skwydhub.com opens it (a test copy in a browser; the real POS is the Android app) |
| `ta/order-app.html` | Public online ordering (order.skwydhub.com/<brand address>; delivery, pickup, in-store via table QR: `?brand=<id>&branch=<id>&table=<n>`; old `order.html` links open it) |
| `ta/track.html` | Delivery tracking and rating (order.skwydhub.com/track/…) |
| `ta/signup.html` | Free-trial sign-up (/signup) |
| `apps/pos` | POS (React Native / Expo). The Android APK (`/skwydhub-pos.apk`) is built by the pos-rn workflow; a web copy is at /pos-app/ |
| `apps/team` | SKWYD Team, SKWYD Driver and SKWYD Insights apps (React Native / Expo, Android APKs from the team-rn workflow) |
| `functions/_middleware.js` | Cloudflare Pages: which page each address opens (order, admin, dev.pos) and the brand's icon on its ordering page |
| `cloudflare/_redirects`, `cloudflare/_headers` | Short links to the latest APKs, old-address redirects, cache and security headers |
| `invoice-doc.js`, `sw.js` | Printed invoices (back office and admin) and the ordering page's service worker (order notifications) |

Everything on the web is published by Cloudflare Pages (`scripts/build-web.sh` builds it into `web/`). The Android apps are built by `.github/workflows/pos-rn.yml` and `team-rn.yml`.

Database: `supabase/` has the live schema snapshot, every dated change with whether it is applied (`supabase/README.md`), tests, and the WhatsApp code edge function.
The Supabase key in `ta/src/lib/supabase.ts` is the public (publishable) key; data is protected by row-level security.
