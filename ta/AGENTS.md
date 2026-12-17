# AGENTS.md — Skwyd Hub back office (Tremor Raw)

Skwyd Hub back office, Skwyd Hub admin site and the POS web app: React 19 · Vite 8 · TypeScript ~6 · Tailwind CSS v4 · React Router 8 (HashRouter) · **Tremor Raw** (Radix UI + tailwind-variants + Remix Icons) · Recharts 3 · TanStack Table 8. Data from Supabase.

Third-party code and its licenses: `THIRD_PARTY_NOTICES.md` and `LICENSES/` (keep them when copying more Tremor code in).

**UI rule: use Tremor Raw with its default look.** Components live in `src/components/tremor/` (Tremor Raw, plus `data-table/` from the Tremor dashboard template). Pages import them directly; there are no wrapper components. `DatePicker.tsx` keeps local changes on purpose (a picked day or range applies at once, no Apply/Cancel; `showRange`). `AreaChart`, `BarChart` and `DonutChart` are patched for Recharts 3 (Tremor upstream is still on Recharts 2): tooltip labels as text, the X-axis tick type, and the donut's clicked-slice fade without `activeIndex`.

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
index.html               # back office + admin entry (src/main.tsx)
pos.html                 # POS web app entry (src/pos/main.tsx), <html class="pos">
order-app.html           # online ordering entry (src/order/main.tsx)
track.html               # delivery tracking entry (src/track/main.tsx)
signup.html              # free-trial sign-up entry (src/signup/main.tsx)
public/                  # copied to the site root: icons, flags/ (country flags, see flags/README.md), pos-files/ (POS icon, new-order sound)
src/
├── main.tsx             # the Vite entry: start.ts, then root.tsx
├── start.ts             # before the first render: admin.* host or ?admin=1 → admin site; old portal addresses → #/…
├── root.tsx             # admin site (skwyd/admin/AdminApp) or AuthProvider → App; also the Next.js entry's (backoffice/)
├── App.tsx              # THE route registry (sign-in gate, AppLayout routes, full-screen Call Center order)
├── index.css            # all Tailwind v4 config: Tremor theme tokens/animations, POS touch rules and motion under .pos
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

## Next.js (backoffice/)

The back office is moving to Next.js in `backoffice/`, which imports this `src/` folder (see `backoffice/AGENTS.md`). Back-office
code must work under both Vite and Next.js: no `import.meta.env` (the base path is `lib/base.ts`), no `?raw`/`?url` imports.
Page addresses: hash routes here (`#/orders`), real ones in Next.js (`/next/orders`), so read and build them with `lib/route.ts`
(`here()`, `pageHref()`, `go()`), never `location.hash`. A new page in `App.tsx` also goes in `paths.ts` (the Next.js build checks).
After a change, build both (`npm run build` here and in `backoffice/`).

## Pages and routes

- `src/App.tsx` is the only source of routes. Adding a back-office page: build it under `skwyd/pages`, register it in `App.tsx`, add it to the menu in `components/layout/app-layout/nav-data.tsx` (label in `LABELS`) and to the permission/module table `G` in `lib/access-lib.ts`.
- Page title: the open menu item's name is shown above the group's tabs by `group-tabs.tsx`; other pages show it with `PageBreadcrumb`.
- Layout follows Tremor's dashboard template and Blocks: KPI cards (`Card` with `dl/dt/dd`, `Badge` deltas), charts in Cards, tables in Cards, settings as sectioned forms (`skwyd/ui/Section`).

## Rules

- Dates shown as dd-mm-yyyy, times 12-hour AM/PM, the word "Store" (not "Branch") in the UI.
- Tailwind v4 config lives only in `src/index.css`. No `tailwind.config.*`, CSS Modules or CSS-in-JS.
- Colours: Tailwind `blue-*` / `gray-*` as Tremor uses them (red/emerald/amber for status). There are no `brand-*`, `warning-*`, `error-*` or `success-*` colours.
- Always add `dark:` styles for new surfaces, text, borders and states.
- Icons: Remix Icon (`@remixicon/react`), imported directly.
- Components: import Tremor Raw from `@/components/tremor/*` directly (Button, Badge, Input, Dialog, …) and `cx` from `@/components/tremor/utils`. No wrapper components or hand-made buttons/inputs; the POS uses the same Tremor parts with touch-size classes.
- Ask before installing packages.
- Don't add new providers or a second routing/navigation source of truth without an explicit requirement.
- Promote code to `components/shared` only when it is genuinely reused across routes.
