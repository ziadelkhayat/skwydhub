<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Skwyd Hub back office in Next.js

The back office is moving from Vite (`ta/`) to Next.js, following Next.js's "migrating from Vite" guide
(`node_modules/next/dist/docs/app/guides/migrating/from-vite.md`).

**Step 1:** the whole back office runs as a single-page app in one catch-all route (`src/app/[[...slug]]`), exactly as the Vite
build. The code is not copied: it stays in `ta/src`, shared with the Vite pages (POS, online ordering, tracking, sign-up), and is
imported from there. `@/` points at `../ta/src` (tsconfig.json), Turbopack's root is the repo (next.config.ts), Tailwind also
scans `ta/src` (src/app/globals.css), and `ta/public` is copied into `public/` before each run.

**Step 2:** real addresses (`/next/orders`, not `/next/#/orders`). The catch-all makes a page for every address in
`ta/src/paths.ts` (`generateStaticParams`), and `not-found.tsx` opens the app too, so an unknown address shows its "Page not found".
Old addresses still open the right page: `#/orders` (email links, bookmarks), and the previous portal's `/items/prd_1`
(`ta/src/start.ts`). A page added to `ta/src/App.tsx` (or to `CRUD` in `skwyd/crud/configs.tsx`) goes in `ta/src/paths.ts`
too: `scripts/check-paths.mjs` stops `dev` and `build` until it is.

**Step 3 (now):** pages move from react-router to Next.js, one at a time. The frame (theme, sign-in, menu, header: `BackOffice`
in `ta/src/App.tsx`) is in the layout (`src/app/layout.tsx` → `_shell/`), so it stays while the page inside changes. react-router
follows Next.js's router (`FollowRouter`, `ta/src/lib/follow-router.tsx`): the shared pages keep their `Link`s and `navigate()`,
and each becomes a Next.js navigation, so Next.js picks the page. Moved so far: the Summary (`src/app/page.tsx`), Orders
(`orders/`) and one order (`order/`). Every other address is still `PageRoutes` (`[...slug]`). To move a page: add
`src/app/<address>/page.tsx` that renders it client-only (like `_pages/orders.tsx`), and add the address to `MOVED`
(`src/app/_pages/moved.ts`), so the catch-all leaves it out; `scripts/check-paths.mjs` checks both.
The site build copies `out/index.txt` to `/next.txt`: Next.js loads the home page's data from there under a base path.

**Next steps:** move the other pages the same way, then move the back-office code here when the Vite build no longer needs it.

| Command         | Purpose                                                  |
| --------------- | -------------------------------------------------------- |
| `npm run dev`   | dev server (needs `npm ci` in `ta/` too)                 |
| `npm run build` | static export in `out/` (`NEXT_BASE_PATH=/next` for /next/) |
| `npm run lint`  | ESLint (Next.js rules)                                   |

The site build (`scripts/build-web.sh`) publishes it at `/next/`; the Vite back office stays the home page.

Rules: code in `ta/src` that the back office uses must work under both bundlers. No `import.meta.env` (use `ta/src/lib/base.ts`
for the base path), no `?raw`/`?url` imports. Read or build a page's address with `ta/src/lib/route.ts` (`here()`, `pageHref()`,
`go()`), never `location.hash` or `"#/…"`: the same code runs on hash routes in Vite and real addresses here. Run `npm run build` and `npm run lint` here and in `ta/` after a change.
