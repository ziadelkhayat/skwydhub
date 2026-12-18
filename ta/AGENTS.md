# AGENTS.md — Skwyd Hub back office (Tremor Raw)

Skwyd Hub back office, Skwyd Hub admin site and the POS web app: React 19 · Vite 8 · TypeScript ~6 · Tailwind CSS v4 · React Router 8 (HashRouter) · **Tremor Raw** (Radix UI + tailwind-variants + Remix Icons) · Recharts 3 · TanStack Table 8. Data from Supabase.

Third-party code and its licenses: `THIRD_PARTY_NOTICES.md` and `LICENSES/` (keep them when copying more Tremor code in).

**The portal (`index.html`, any address but admin.*) is Tremor's six templates, rebuilt from scratch** (Dec 2026): `src/portal/<template>/` holds each template's code as Tremor ships it (Dashboard, Insights, Overview, Planner, Database website, Solar landing), converted to Tailwind 4 with `@tailwindcss/upgrade` and moved from Next.js to Vite. `src/portal/App.tsx` is the portal's only route registry: each template has its own address (`/dashboard`, `/insights`, `/overview`, `/planner`, `/site`, `/solar`) and keeps its own layouts; `Home.tsx` is the start page. Next.js pieces are replaced by `src/portal/shim/` (`next/link`, `next/navigation`, `next/image`, fonts, `next/headers`): a template's absolute links stay as written and the shims add its section's base (`BaseCtx`). Styles: `src/portal/portal.css` only (the templates' merged `@theme`). Template code keeps Tremor's own style (lint overrides for `src/portal/*/src/**`); local changes are marked `portal:` in comments (Recharts 3 tooltip labels and axis-label classes, Shiki in the browser, Insights' date ranges counting from the sample data's last day). The previous back office (`src/App.tsx`, `skwyd/pages`, `skwyd/crud`) is no longer routed and stays in the code only until it is removed. The Skwyd Hub admin (admin.* or `?admin=1`) loads through `src/admin-root.tsx` with `index.css`, unchanged. The call center order screen (`#/call-center-order`) also keeps its own screen: `src/cc-root.tsx` loads it with `index.css`, the toasts and confirmations it was built with; the portal's Call center board opens it with a page load, and any other address there goes back to the portal. The POS and ordering pages keep Tremor Raw (`src/components/tremor/`) with their own styles.

## Commands

| Command            | Purpose                                |
| ------------------ | -------------------------------------- |
| `npm run dev`      | Vite dev server                        |
| `npm run build`    | `tsc -b` + Vite production build       |
| `npm run lint`     | Oxlint + ESLint (`lint:fast` = Oxlint) |
| `npm run lint:fix` | Oxlint fixes, then ESLint fixes        |
| `npm run format`   | Prettier across the repo               |

There is no test suite. **Run `npm run build` and `npm run lint` after every change.** The lint is clean (`no-explicit-any` is off on purpose for Supabase rows); keep it clean.

## Where things live

```text
index.html               # portal + admin entry (src/main.tsx picks one)
pos.html                 # POS web app entry (src/pos/main.tsx), <html class="pos">
order-app.html           # online ordering entry (src/order/main.tsx)
track.html               # delivery tracking entry (src/track/main.tsx)
signup.html              # free-trial sign-up entry (src/signup/main.tsx)
public/                  # copied to the site root: icons, flags/ (country flags, see flags/README.md), pos-files/ (POS icon, new-order sound)
src/
├── main.tsx             # admin.* host or ?admin=1 → admin-root.tsx (admin, index.css), else portal/main-root.tsx
├── portal/              # the portal: Tremor templates (see above), App.tsx routes, Home.tsx, shim/, portal.css
├── App.tsx              # the previous back office's routes (not loaded any more)
├── index.css            # Tailwind v4 config for the admin, POS and ordering pages (the portal uses portal/portal.css)
├── components/
│   ├── tremor/          # Tremor Raw components, utils.ts (cx, focusRing, focusInput, hasErrorInput), lib/ (chartUtils, useToast)
│   ├── layout/app-layout/  # sidebar (Tremor dashboard template), nav-data.tsx (menu), group-tabs (page title + TabNavigation), global search
│   └── shared/          # skwyd-logo (keep as is), page-breadcrumb (page title on pages outside a menu group), scroll-to-top, xlink
├── lib/                 # supabase client, auth, db (useCol/put/softDelete), access (permissions, plan, subscription bar), helpers
├── skwyd/
│   ├── pages/           # back-office pages
│   ├── crud/            # CrudPage + configs: the generic list/edit pages (one config per route)
│   ├── ui/              # shared page pieces: kit (F form row, L, titled Card — built from Tremor Label/Card), Section, DateInput, PickMany, confirm, toast…
│   └── admin/           # Skwyd Hub admin site
├── order/               # online ordering (order-app.html): lib/ data, cart, theme; ui/ pages
├── track/               # delivery tracking and rating (track.html)
├── signup/              # free-trial sign-up (signup.html)
├── pos/                 # POS web app (Tremor Raw look at touch sizes: big buttons, tiles, keypads; keep the motion.ts animation hooks)
└── contexts/            # ThemeProvider / useTheme
```

Path alias: `@/*` → `src/*`.

## Pages and routes

- Portal pages: add them in `src/portal/App.tsx` under the template section they belong to; build them from that template's own components (`src/portal/<template>/src/components`).

## Rules

- Dates: as each template writes them; the POS and ordering pages use dd-mm-yyyy and 12-hour AM/PM. The word "Store" (not "Branch") in Skwyd UI text.
- Tailwind v4 config lives in `src/index.css` (admin, POS, ordering) and `src/portal/portal.css` (portal). No `tailwind.config.*`, CSS Modules or CSS-in-JS.
- Colours: Tailwind's palette as Tremor uses it (`blue-*` primary, `gray-*` neutrals, red/emerald/amber for status).
- Always add `dark:` styles for new surfaces, text, borders and states.
- Icons: Remix Icon (`@remixicon/react`) everywhere, as Tremor uses (a few template files use `lucide-react` as shipped).
- Components: import Tremor Raw from `@/components/tremor/*` directly (Button, Badge, Input, Dialog, …) and `cx` from `@/components/tremor/utils`. No wrapper components or hand-made buttons/inputs; the POS uses the same Tremor parts with touch-size classes.
- Ask before installing packages.
- Don't add new providers or a second routing/navigation source of truth without an explicit requirement.
- Promote code to `components/shared` only when it is genuinely reused across routes.
