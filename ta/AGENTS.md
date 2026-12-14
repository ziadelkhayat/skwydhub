# AGENTS.md — Skwyd Hub back office (Tremor Raw)

Skwyd Hub back office, Skwyd Hub admin site and the POS web app: React 19 · Vite 8 · TypeScript ~6 · Tailwind CSS v4 · React Router 8 (HashRouter) · **Tremor Raw** (Radix UI + tailwind-variants + Remix Icons) · Recharts 3 · TanStack Table 8. Data from Supabase.

Third-party code and its licenses: `THIRD_PARTY_NOTICES.md` and `LICENSES/` (keep them when copying more Tremor code in).

**UI rule: Tremor Raw parts, dressed in the Foodics Console look in the back office.** `main.tsx` puts `bo` on `<html>`; `index.css` (`html.bo`) maps Tremor's `blue-*` to the two Foodics purples (600 #440099 primary, 500 #7457c5 selected) and `gray-*` to Apple system gray, with IBM Plex Sans, 8px corners and one soft shadow (`--shadow-fx`). Tremor components carry `in-[.bo]:` classes for Foodics sizes (40px buttons and fields, pill badges, borderless shadowed cards). The POS and ordering pages have no `.bo` and keep Tremor's default look. Layout: 296px grey sidebar with 56px rows, 80px top bar (search, user), page title 28px with the page's buttons on its right (`components/shared/page-title.tsx`: `PageActions`; a DataTable's `actions` move there by themselves), lists in one table card (tabs and filters on top). Components live in `src/components/tremor/` (Tremor Raw, plus `data-table/` from the Tremor dashboard template). Pages import them directly; there are no wrapper components. In the back office, dates are picked with `skwyd/ui/FxDate.tsx` (the Foodics Console picker: two clicks for a range, month view, Sunday weeks); `DateInput`/`RangeInput` switch to it under `.bo`. `DatePicker.tsx` keeps local changes on purpose (a picked day or range applies at once, no Apply/Cancel; `showRange`). `AreaChart`, `BarChart` and `DonutChart` are patched for Recharts 3 (Tremor upstream is still on Recharts 2): tooltip labels as text, the X-axis tick type, and the donut's clicked-slice fade without `activeIndex`.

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
├── main.tsx             # admin.* host or ?admin=1 → skwyd/admin/AdminApp, else AuthProvider → App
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

## Pages and routes

- `src/App.tsx` is the only source of routes. Adding a back-office page: build it under `skwyd/pages`, register it in `App.tsx`, add it to the menu in `components/layout/app-layout/nav-data.tsx` (label in `LABELS`) and to the permission/module table `G` in `lib/access-lib.ts`.
- Page title: the open menu item's name is shown above the group's tabs by `group-tabs.tsx`; other pages show it with `PageBreadcrumb`.
- Layout follows the Foodics Console (see above) built from Tremor's dashboard template parts: KPI cards (`Card` with `dl/dt/dd`, `Badge` deltas), charts in Cards, tables in Cards, settings as sectioned forms (`skwyd/ui/Section`).

## Rules

- Dates: in the back office as the Foodics Console writes them — yyyy-mm-dd in fields, "December 14, 07:04pm" for a moment (`fmtDate`, `fmtDateTime`, the DatePicker); elsewhere dd-mm-yyyy and 12-hour AM/PM. The word "Store" (not "Branch") in the UI.
- Tailwind v4 config lives only in `src/index.css`. No `tailwind.config.*`, CSS Modules or CSS-in-JS.
- Colours: Tailwind `blue-*` / `gray-*` as Tremor uses them (red/emerald/amber for status); in the back office `blue-*` is the Foodics purple, status Badges are Foodics' solid pills and filters draw as Foodics dropdown boxes (`FilterBoxed`). There are no `brand-*`, `warning-*`, `error-*` or `success-*` colours.
- Always add `dark:` styles for new surfaces, text, borders and states.
- Icons: in the back office, Google Material Design icons from `react-icons/md` (as the Foodics Console uses), imported directly; the POS and ordering pages keep Remix Icon (`@remixicon/react`).
- Components: import Tremor Raw from `@/components/tremor/*` directly (Button, Badge, Input, Dialog, …) and `cx` from `@/components/tremor/utils`. No wrapper components or hand-made buttons/inputs; the POS uses the same Tremor parts with touch-size classes.
- Ask before installing packages.
- Don't add new providers or a second routing/navigation source of truth without an explicit requirement.
- Promote code to `components/shared` only when it is genuinely reused across routes.
