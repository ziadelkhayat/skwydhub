# POS browser tests

Each test opens a POS app's web build in Chromium with Playwright. The database is stood in for by `mock.cjs`: a store, a
register with an open shift, two menu items, a staff member with PIN 12345, and gift cards. No request reaches the real
project. They need Playwright with Chromium installed (`require("playwright")`). It is not a dependency of the apps.

| Test | App | What it does |
| --- | --- | --- |
| `pos-tablet-gift.cjs` | tablet POS (`apps/pos`) | sells a 50 gift card, pays a 30 sale with it, returns one item to the card (manager PIN) |
| `pos-web-gift.cjs` | web POS (`ta/pos.html`) | the same, and checks the register marks itself for the customer display |

```
cd apps/pos && npx expo export --platform web --output-dir /tmp/pos-web && cd ../..
node e2e/pos-tablet-gift.cjs /tmp/pos-web

cd ta && npm run build && cd ..
node e2e/pos-web-gift.cjs ta/dist
```

Each check prints a line starting with `ok`, and the run ends with "all passed" (exit code 0). On a failure it prints FAILED
with the reason and saves `zz-failed.png`. The screenshots go to the folder given as the second argument (default: the
system temp folder).
