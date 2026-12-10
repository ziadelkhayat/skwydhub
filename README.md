# skwyd hub

skwyd hub: back office, POS, staff apps and multi-brand online ordering for restaurants, running on Supabase.

| Where | What it is |
|---|---|
| `ta/` | Back office (portal.skwydhub.com) and Skwyd Hub admin (admin.skwydhub.com: businesses, subscriptions, invoices). React + Vite + Tremor. The same build makes the POS web app (`pos.html`) |
| `apps/pos` | POS (React Native / Expo). The Android APK (`/skwydhub-pos.apk`) is built by the pos-rn workflow; a web copy is at `/pos-app/` |
| `apps/team` | SKWYD Team, SKWYD Driver and SKWYD Insights apps (React Native / Expo), built into Android APKs by the team-rn workflow |
| `order.html` | Public online ordering (order.skwydhub.com; dine-in via table QR: `order.html?brand=<id>&branch=<id>&table=<n>`) |
| `track.html` | Delivery tracking and rating page (order.skwydhub.com/track/…) |
| `signup.html` | Free-trial sign-up |
| `functions/_middleware.js` | Cloudflare Pages function: picks the page for each host name |
| `supabase/` | The live schema snapshot and every change since (applied as Supabase migrations), tests, the WhatsApp code edge function |

The website (back office, admin, online ordering) is published on Cloudflare Pages: `scripts/build-web.sh` builds it into `web/`.

The Supabase key in the code is the public (publishable) key; data is protected by row-level security.
