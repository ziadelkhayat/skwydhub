# AGENTS.md — Skwyd Hub back office (Tremor)

Skwyd Hub back office and admin: React 19 · Vite 8 · TypeScript ~6 · Tailwind CSS v4 · React Router 8 · **Tremor Raw** (Radix UI + tailwind-variants + Remix Icons) · Recharts 2 · TanStack Table 8. Data from Supabase.

**UI rule: use Tremor.** Components live in `src/components/tremor/` (copied from Tremor Raw and the Tremor dashboard template). `src/components/ui/*` are thin wrappers over them that keep older prop names. Lists use `components/tremor/data-table/DataTable`, settings and record pages use `skwyd/ui/Section` (template settings layout), the Summary uses `components/tremor/overview`. Icons: `@remixicon/react` (re-exported under old names from `@/icons`).

## Commands

| Command            | Purpose                                |
| ------------------ | -------------------------------------- |
| `npm run dev`      | Vite dev server                        |
| `npm run build`    | `tsc -b` + Vite production build       |
| `npm run lint`     | Oxlint + ESLint (`lint:fast` = Oxlint) |
| `npm run lint:fix` | Oxlint fixes, then ESLint fixes        |
| `npm run format`   | Prettier across the repo               |

There is no test suite. **Run `npm run build` and `npm run lint` after every change.** (`npm run lint` must report no errors.)

## Where Things Live

```text
index.html               # back office entry (src/main.tsx); admin.skwydhub.com opens the Skwyd Hub admin from it
pos.html                 # POS web app entry (src/pos/main.tsx)
src/
├── main.tsx             # old-URL redirects → HashRouter → providers → App (or skwyd/admin/AdminApp on admin.*)
├── App.tsx              # THE route registry for the back office (pages lazy-loaded and pre-fetched after sign-in)
├── index.css            # All Tailwind v4 config: @theme tokens, @utility classes, dark variant, POS motion
├── components/
│   ├── layout/app-layout/   # Shell: sidebar, group tabs, global search, user menu; nav entries in nav-data.tsx
│   ├── shared/              # Cross-route widgets (logo, breadcrumb, xlink, scroll-to-top)
│   ├── tremor/              # Tremor Raw components (charts, data-table, inputs, dialogs…)
│   └── ui/                  # Thin wrappers over tremor/ that keep older prop names
├── skwyd/
│   ├── pages/           # One file per back-office page
│   ├── crud/            # Generic list/record pages (configs.tsx describes each collection)
│   ├── admin/           # Skwyd Hub admin (businesses, subscriptions, invoices)
│   └── ui/              # Back-office widgets (Section, Record, pickers, toast, confirm…)
├── pos/                 # POS web app: lib/ (cart maths, store, printing), ui/ (screens)
├── lib/                 # Supabase client, auth, data cache (db.ts), access rules, helpers
├── contexts/            # ThemeProvider / useTheme
├── i18n/ + messages/    # i18next setup and en/ar/es/de strings (only the shell uses them so far)
├── icons/               # Remix icons re-exported under the names the code uses
└── utils/               # cn(), get-initials
```

Path alias: `@/*` → `src/*`.

## Routing

- `src/App.tsx` is the **only** source of back-office routes; folder structure does not generate URLs. Import `Link`/hooks from `react-router`.
- The app uses a `HashRouter` (`#/orders`); `main.tsx` rewrites addresses from the previous portal (`/orders`, `#orders`) to the new ones.
- Record pages take their id from the query string (`#/item?id=prd_x`).
- Adding a page: create it in `src/skwyd/pages/`, register it in `App.tsx` with `L(() => import(...))`, and add its sidebar entry in `components/layout/app-layout/nav-data.tsx`.

## Components and State

- Pages default-export; primitives/utilities named-export.
- Build from Tremor Raw components (`src/components/tremor/`, `tailwind-variants`, `cx()`). Don't introduce another component library.
- Data: read collections with the hooks in `src/lib/db.ts` (cached, realtime-refreshed); Supabase rows are untyped JSON, so `any` is the accepted type for them.
- Tables: Tremor `DataTable` on TanStack Table **v8**. Charts: Tremor charts (Recharts 2, react-is 19 override in package.json).
- Theme: `useTheme` from `@/contexts` (`light` | `dark` | `auto`).

## i18n

- Never reinitialize i18next (`src/i18n/config.ts`; provider mounted once in `main.tsx`).
- Locales `en` (fallback), `ar` (RTL), `es`, `de`. A new translated string goes into all four `src/messages/*.json` files. Use `useTranslations("namespace")` from `@/i18n`.

## Styling

- Tailwind v4 config lives only in `src/index.css`. Never add `tailwind.config.*`, CSS Modules, or CSS-in-JS.
- Tailwind's default theme with Inter (`--font-sans`) and Tremor's animations in `@theme`. Colours: Tailwind `blue-*` and `gray-*` as Tremor uses them.
- Always add `dark:` styles for new surfaces, text, borders, and states.
- RTL: use logical utilities (`ms/me`, `ps/pe`, `inset-s/e`, `border-s/e`, `text-start/end`, logical radius) and `rtl:` variants to flip directional icons/transforms.
- Third-party CSS overrides go in the matching section of `index.css`.

## Icons and Assets

- Icons: Remix Icon (`@remixicon/react`), the set Tremor uses; `@/icons` re-exports the ones in use under their old names.
- `public/` assets are served from the site root (`/favicon.png`, `/pos-files/...`); in code use `import.meta.env.BASE_URL` + path.

## Boundaries

- Ask before installing packages.
- Don't add new providers or a second routing/navigation source of truth without an explicit requirement.
- Promote code to `components/shared` or `components/ui` only when it is genuinely reused across routes.
