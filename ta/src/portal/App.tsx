// The Skwyd Hub portal, rebuilt from Tremor's six templates. Each template keeps its own layouts and pages
// under its own address; its links stay as the template wrote them and the shims add the section's base.
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { MDXProvider } from "@mdx-js/react";
import { ThemeProvider } from "next-themes";
import { NuqsAdapter } from "nuqs/adapters/react";
import { Navigate, Outlet, Route, Routes } from "react-router";
import { BaseCtx } from "./shim/base";
import Home from "./Home";

const L = (f: () => Promise<{ default: ComponentType<any> }>) => lazy(f) as LazyExoticComponent<ComponentType<any>>;

// a page
const P = ({ c: C }: { c: LazyExoticComponent<ComponentType<any>> }) => <Suspense fallback={null}><C /></Suspense>;
// a layout around the pages under it
const W = ({ c: C }: { c: LazyExoticComponent<ComponentType<any>> }) => <Suspense fallback={null}><C><Outlet /></C></Suspense>;
// a template's section: its address and its root layout
const Section = ({ base, root: R }: { base: string; root: LazyExoticComponent<ComponentType<any>> }) =>
  <BaseCtx.Provider value={base}><Suspense fallback={null}><R><Outlet /></R></Suspense></BaseCtx.Provider>;

// ── Dashboard ──
const dash = {
  root: L(() => import("./dashboard/src/app/layout")), main: L(() => import("./dashboard/src/app/(main)/layout")), settings: L(() => import("./dashboard/src/app/settings/layout")),
  overview: L(() => import("./dashboard/src/app/(main)/overview/page")), details: L(() => import("./dashboard/src/app/(main)/details/page")),
  general: L(() => import("./dashboard/src/app/settings/general/page")), billing: L(() => import("./dashboard/src/app/settings/billing/page")), users: L(() => import("./dashboard/src/app/settings/users/page")),
  nf: L(() => import("./dashboard/src/app/not-found")),
};
// ── Insights ──
const ins = {
  root: L(() => import("./insights/src/app/layout")), app: L(() => import("./insights/src/app/(dashboard)/layout")), settings: L(() => import("./insights/src/app/settings/layout")), onb: L(() => import("./insights/src/app/onboarding/layout")),
  reports: L(() => import("./insights/src/app/(dashboard)/reports/page")), reportsLoading: L(() => import("./insights/src/app/(dashboard)/reports/loading")), transactions: L(() => import("./insights/src/app/(dashboard)/transactions/page")),
  audit: L(() => import("./insights/src/app/settings/audit/page")), billing: L(() => import("./insights/src/app/settings/billing/page")), users: L(() => import("./insights/src/app/settings/users/page")),
  login: L(() => import("./insights/src/app/login/page")),
  products: L(() => import("./insights/src/app/onboarding/products/page")), employees: L(() => import("./insights/src/app/onboarding/employees/page")), infrastructure: L(() => import("./insights/src/app/onboarding/infrastructure/page")),
  nf: L(() => import("./insights/src/app/not-found")),
};
// ── Overview ──
const ov = {
  root: L(() => import("./overview/src/app/layout")), app: L(() => import("./overview/src/app/(dashboard)/layout")),
  support: L(() => import("./overview/src/app/(dashboard)/support/page")), retention: L(() => import("./overview/src/app/(dashboard)/retention/page")),
  workflow: L(() => import("./overview/src/app/(dashboard)/workflow/page")), agents: L(() => import("./overview/src/app/(dashboard)/agents/page")),
  login: L(() => import("./overview/src/app/login/page")),
};
// ── Planner ──
const pl = {
  root: L(() => import("./planner/src/app/layout")), quotes: L(() => import("./planner/src/app/quotes/layout")),
  overview: L(() => import("./planner/src/app/quotes/overview/page")), monitoring: L(() => import("./planner/src/app/quotes/monitoring/page")), audits: L(() => import("./planner/src/app/quotes/audits/page")),
};
// ── Database (website) ──
const db = {
  root: L(() => import("./database/src/app/layout")), home: L(() => import("./database/src/app/page")),
  aboutL: L(() => import("./database/src/app/about/layout")), about: L(() => import("./database/src/app/about/page")),
  pricingL: L(() => import("./database/src/app/pricing/layout")), pricing: L(() => import("./database/src/app/pricing/page")),
  changelogL: L(() => import("./database/src/app/changelog/layout")),
  changelog: L(() => Promise.all([import("./database/src/app/changelog/page.mdx"), import("./database/src/mdx-components")]).then(([m, c]) => ({
    default: () => <MDXProvider components={c.useMDXComponents({})}><m.default /></MDXProvider>,
  }))),
  nf: L(() => import("./database/src/app/not-found")),
};
// ── Solar (landing page) ──
const so = { root: L(() => import("./solar/src/app/layout")), home: L(() => import("./solar/src/app/page")), nf: L(() => import("./solar/src/app/not-found")) };

export default function PortalApp() {
  return (
    <ThemeProvider defaultTheme="system" attribute="class" disableTransitionOnChange>
      <NuqsAdapter>
        <Routes>
          <Route index element={<Home />} />

          <Route path="dashboard" element={<Section base="/dashboard" root={dash.root} />}>
            <Route index element={<Navigate to="overview" replace />} />
            <Route element={<W c={dash.main} />}>
              <Route path="overview" element={<P c={dash.overview} />} />
              <Route path="details" element={<P c={dash.details} />} />
            </Route>
            <Route path="settings" element={<W c={dash.settings} />}>
              <Route index element={<Navigate to="general" replace />} />
              <Route path="general" element={<P c={dash.general} />} />
              <Route path="billing" element={<P c={dash.billing} />} />
              <Route path="users" element={<P c={dash.users} />} />
            </Route>
            <Route path="*" element={<P c={dash.nf} />} />
          </Route>

          <Route path="insights" element={<Section base="/insights" root={ins.root} />}>
            <Route index element={<Navigate to="reports" replace />} />
            <Route path="login" element={<P c={ins.login} />} />
            <Route path="onboarding" element={<W c={ins.onb} />}>
              <Route index element={<Navigate to="products" replace />} />
              <Route path="products" element={<P c={ins.products} />} />
              <Route path="employees" element={<P c={ins.employees} />} />
              <Route path="infrastructure" element={<P c={ins.infrastructure} />} />
            </Route>
            <Route element={<W c={ins.app} />}>
              <Route path="reports" element={<Suspense fallback={<ins.reportsLoading />}><ins.reports /></Suspense>} />
              <Route path="transactions" element={<P c={ins.transactions} />} />
            </Route>
            <Route path="settings" element={<W c={ins.settings} />}>
              <Route index element={<Navigate to="billing" replace />} />
              <Route path="audit" element={<P c={ins.audit} />} />
              <Route path="billing" element={<P c={ins.billing} />} />
              <Route path="users" element={<P c={ins.users} />} />
            </Route>
            <Route path="*" element={<P c={ins.nf} />} />
          </Route>

          <Route path="overview" element={<Section base="/overview" root={ov.root} />}>
            <Route index element={<Navigate to="support" replace />} />
            <Route path="login" element={<P c={ov.login} />} />
            <Route element={<W c={ov.app} />}>
              <Route path="support" element={<P c={ov.support} />} />
              <Route path="retention" element={<P c={ov.retention} />} />
              <Route path="workflow" element={<P c={ov.workflow} />} />
              <Route path="agents" element={<P c={ov.agents} />} />
            </Route>
          </Route>

          <Route path="planner" element={<Section base="/planner" root={pl.root} />}>
            <Route index element={<Navigate to="quotes/overview" replace />} />
            <Route path="quotes" element={<W c={pl.quotes} />}>
              <Route index element={<Navigate to="overview" replace />} />
              <Route path="overview" element={<P c={pl.overview} />} />
              <Route path="monitoring" element={<P c={pl.monitoring} />} />
              <Route path="audits" element={<P c={pl.audits} />} />
            </Route>
          </Route>

          <Route path="site" element={<Section base="/site" root={db.root} />}>
            <Route index element={<P c={db.home} />} />
            <Route path="about" element={<W c={db.aboutL} />}><Route index element={<P c={db.about} />} /></Route>
            <Route path="pricing" element={<W c={db.pricingL} />}><Route index element={<P c={db.pricing} />} /></Route>
            <Route path="changelog" element={<W c={db.changelogL} />}><Route index element={<P c={db.changelog} />} /></Route>
            <Route path="*" element={<P c={db.nf} />} />
          </Route>

          <Route path="solar" element={<Section base="/solar" root={so.root} />}>
            <Route index element={<P c={so.home} />} />
            <Route path="*" element={<P c={so.nf} />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </NuqsAdapter>
    </ThemeProvider>
  );
}
