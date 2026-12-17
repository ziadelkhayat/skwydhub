#!/usr/bin/env bash
# Builds the website Cloudflare Pages publishes (portal., admin., order. and dev.pos.skwydhub.com; functions/_middleware.js picks the page per address).
# The POS, Team, Driver and Insights apps ship as Android apps (GitHub workflows pos-rn and team-rn); a web copy of the React Native POS is built at /pos-app/.
set -euo pipefail
rm -rf web && mkdir -p web
# files the back office loads (invoice-doc.js: printed invoices) and the ordering page's service worker (order notifications)
cp invoice-doc.js sw.js web/
cp skwyd-icon-32.png skwyd-icon-180.png web/
cp cloudflare/_redirects cloudflare/_headers web/
# the back office (React, Tremor) is the site's home page; the old /v2/ address redirects here. The same build makes pos.html (POS web app), order-app.html, track.html and signup.html
(cd ta && npm ci --no-audit --no-fund && SKWYD_BASE=/ npx vite build) && cp -r ta/dist/. web/ && echo "Built the back office (React) at /"
# the back office in Next.js (backoffice/, being moved from Vite page by page) at /next/, to try next to the live one. It uses ta/src
# and ta/node_modules (installed above); if it can't build, the rest of the site still publishes. Next.js loads the home page's
# data (Summary) from /next.txt, next to the folder rather than in it, so out/index.txt is copied there too.
(cd backoffice && npm ci --no-audit --no-fund && NEXT_TELEMETRY_DISABLED=1 NEXT_BASE_PATH=/next npm run build && cp -r out ../web/next \
  && cp out/index.txt ../web/next.txt \
  && echo "Built the back office (Next.js) at /next/") || echo "The Next.js back office didn't build; skipped"
# the new POS (React Native, apps/pos) as a web app at /pos-app/ (dev.pos.skwydhub.com itself opens pos.html); if it can't build, the rest of the site still publishes.
# Cloudflare Pages doesn't publish folders named node_modules, so the fonts Expo puts in assets/node_modules move to assets/nm.
(cd apps/pos && npm ci --no-audit --no-fund && EXPO_NO_TELEMETRY=1 SKWYD_WEB_BASE=/pos-app npx expo export -p web --output-dir ../../web/pos-app \
  && { [ ! -d ../../web/pos-app/assets/node_modules ] || mv ../../web/pos-app/assets/node_modules ../../web/pos-app/assets/nm; } \
  && { grep -rl "assets/node_modules/" ../../web/pos-app || true; } | xargs -r sed -i "s#assets/node_modules/#assets/nm/#g" \
  && echo "Built the POS web app at /pos-app/") || echo "The POS web app didn't build; skipped"
echo "Built web/: $(ls web | tr '\n' ' ')"
