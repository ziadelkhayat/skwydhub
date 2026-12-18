// The Skwyd Hub portal, rebuilt from Tremor's six templates. Each template keeps its own layouts and pages
// under its own address; its links stay as the template wrote them and the shims add the section's base.
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { MDXProvider } from "@mdx-js/react";
import { ThemeProvider } from "next-themes";
import { NuqsAdapter } from "nuqs/adapters/react";
import { Navigate, Outlet, Route, Routes } from "react-router";
import { BaseCtx } from "./shim/base";
import Home from "./Home";
import Gate from "./app/Gate";
import Frame from "./app/Frame";

const L = (f: () => Promise<{ default: ComponentType<any> }>) => lazy(f) as LazyExoticComponent<ComponentType<any>>;

// Skwyd pages (signed in)
const app = {
  summary: L(() => import("./app/pages/Summary")), reports: L(() => import("./app/pages/Reports")), reportsL: L(() => import("./app/pages/ReportsHub").then(m => ({ default: m.ReportsLayout }))),
  hub: L(() => import("./app/pages/ReportsHub").then(m => ({ default: m.Hub }))), report: L(() => import("./app/pages/ReportsHub").then(m => ({ default: m.Report }))), orders: L(() => import("./app/pages/Orders")),
  customers: L(() => import("./app/pages/Customers")),
  catalogL: L(() => import("./app/pages/Catalog").then(m => ({ default: m.CatalogLayout }))),
  items: L(() => import("./app/pages/Catalog").then(m => ({ default: m.Items }))), categories: L(() => import("./app/pages/Catalog").then(m => ({ default: m.Categories }))),
  modifiers: L(() => import("./app/pages/Catalog").then(m => ({ default: m.Modifiers }))), combos: L(() => import("./app/pages/Catalog").then(m => ({ default: m.Combos }))),
  modifier: L(() => import("./app/pages/Modifier")), option: L(() => import("./app/pages/Option")),
  item: L(() => import("./app/pages/Item")),
  marketingL: L(() => import("./app/pages/Marketing").then(m => ({ default: m.MarketingLayout }))), promotions: L(() => import("./app/pages/Promotions")),
  discounts: L(() => import("./app/pages/Marketing").then(m => ({ default: m.Discounts }))), discount: L(() => import("./app/pages/Marketing").then(m => ({ default: m.Discount }))),
  coupons: L(() => import("./app/pages/Marketing").then(m => ({ default: m.Coupons }))), loyalty: L(() => import("./app/pages/Marketing").then(m => ({ default: m.Loyalty }))), channels: L(() => import("./app/pages/Channels")), channel: L(() => import("./app/pages/ChannelMenu")),
  inventoryL: L(() => import("./app/pages/Inventory").then(m => ({ default: m.InventoryLayout }))),
  invItems: L(() => import("./app/pages/Inventory").then(m => ({ default: m.InvItems }))), stock: L(() => import("./app/pages/Inventory").then(m => ({ default: m.Stock }))),
  settingsL: L(() => import("./app/pages/Settings").then(m => ({ default: m.SettingsLayout }))),
  general: L(() => import("./app/pages/Settings").then(m => ({ default: m.General }))), stores: L(() => import("./app/pages/Settings").then(m => ({ default: m.Stores }))),
  users: L(() => import("./app/pages/Settings").then(m => ({ default: m.Users }))), taxes: L(() => import("./app/pages/Settings").then(m => ({ default: m.Taxes }))),
  payments: L(() => import("./app/pages/Settings").then(m => ({ default: m.Payments }))),
  devices: L(() => import("./app/pages/Devices").then(m => ({ default: m.Devices }))), device: L(() => import("./app/pages/Devices").then(m => ({ default: m.Device }))),
  zones: L(() => import("./app/pages/Zones")), callCenter: L(() => import("./app/pages/CallCenter")), ccOrder: L(() => import("./app/pages/CcOrder")), brand: L(() => import("./app/pages/Brand")), store: L(() => import("./app/pages/Store")), summaryCards: L(() => import("./app/pages/SummaryCards")),
  brands: L(() => import("./app/pages/Setup").then(m => ({ default: m.Brands }))), roles: L(() => import("./app/pages/Setup").then(m => ({ default: m.Roles }))), charges: L(() => import("./app/pages/Setup").then(m => ({ default: m.Charges }))),
  suppliers: L(() => import("./app/pages/Setup").then(m => ({ default: m.Suppliers }))), warehouses: L(() => import("./app/pages/Setup").then(m => ({ default: m.Warehouses }))),
  invItem: L(() => import("./app/pages/InvItem").then(m => ({ default: m.InvItem }))), supplier: L(() => import("./app/pages/InvItem").then(m => ({ default: m.Supplier }))),
  invHistory: L(() => import("./app/pages/InvReports").then(m => ({ default: m.InvHistory }))), purchases: L(() => import("./app/pages/InvReports").then(m => ({ default: m.Purchases }))),
  orderTx: L(() => import("./app/pages/OrderTx").then(m => ({ default: m.OrderTxList }))), orderTxOne: L(() => import("./app/pages/OrderTx").then(m => ({ default: m.OrderTxOne }))),
  webOrdering: L(() => import("./app/pages/WebOrdering")), webOrderingL: L(() => import("./app/pages/WebOrdering").then(m => ({ default: m.WebOrderingLayout }))), marketplace: L(() => import("./app/pages/Marketplace")),
  reasons: L(() => import("./app/pages/Lists").then(m => ({ default: m.Reasons }))), tags: L(() => import("./app/pages/Lists").then(m => ({ default: m.Tags }))),
  allergens: L(() => import("./app/pages/Lists").then(m => ({ default: m.Allergens }))), currency: L(() => import("./app/pages/Currency")), kitchenFlows: L(() => import("./app/pages/KitchenFlows")),
  reservations: L(() => import("./app/pages/Reservations")), account: L(() => import("./app/pages/Account").then(m => ({ default: m.Account }))),
  subscription: L(() => import("./app/pages/Account").then(m => ({ default: m.Subscription }))),
  invCategories: L(() => import("./app/pages/Inventory").then(m => ({ default: m.InvCategories }))),
  teamL: L(() => import("./app/pages/Team").then(m => ({ default: m.TeamLayout }))), timeClock: L(() => import("./app/pages/Team").then(m => ({ default: m.TimeClock }))),
  requests: L(() => import("./app/pages/Team").then(m => ({ default: m.Requests }))), schedule: L(() => import("./app/pages/Schedule")), payroll: L(() => import("./app/pages/Payroll")),
  staffDocs: L(() => import("./app/pages/StaffDocs")), tasks: L(() => import("./app/pages/Tasks")), knowledge: L(() => import("./app/pages/Knowledge")),
  teamChat: L(() => import("./app/pages/Chat").then(m => ({ default: m.TeamChat }))), applications: L(() => import("./app/pages/Chat").then(m => ({ default: m.Applications }))),
  invDocs: L(() => import("./app/pages/InvDocs").then(m => ({ default: m.DocList }))), invDoc: L(() => import("./app/pages/InvDocs").then(m => ({ default: m.Doc }))), giftCards: L(() => import("./app/pages/Marketing").then(m => ({ default: m.GiftCards }))),
};

// a page
const P = ({ c: C }: { c: LazyExoticComponent<ComponentType<any>> }) => <Suspense fallback={null}><C /></Suspense>;
// a section layout that draws its own <Outlet /> (Skwyd pages)
const PL = ({ c: C }: { c: LazyExoticComponent<ComponentType<any>> }) => <Suspense fallback={null}><C /></Suspense>;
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
          <Route element={<Gate />}>
            <Route element={<Frame />}>
              <Route index element={<P c={app.summary} />} />
              <Route path="reports" element={<PL c={app.reportsL} />}>
                <Route index element={<P c={app.reports} />} />
                <Route path=":hub" element={<P c={app.hub} />} />
              </Route>
              <Route path="reports/:hub/:rk" element={<P c={app.report} />} />
              <Route path="orders" element={<P c={app.orders} />} />
              <Route path="customers" element={<P c={app.customers} />} />
              <Route path="marketing/discounts/:id" element={<P c={app.discount} />} />
              <Route path="marketing" element={<PL c={app.marketingL} />}>
                <Route index element={<Navigate to="promotions" replace />} />
                <Route path="promotions" element={<P c={app.promotions} />} />
                <Route path="discounts" element={<P c={app.discounts} />} />
                <Route path="coupons" element={<P c={app.coupons} />} />
                <Route path="gift-cards" element={<P c={app.giftCards} />} />
                <Route path="loyalty" element={<P c={app.loyalty} />} />
              </Route>
              <Route path="call-center" element={<P c={app.callCenter} />} />
              <Route path="call-center/order" element={<P c={app.ccOrder} />} />
              <Route path="channels" element={<P c={app.channels} />} />
              <Route path="web-ordering" element={<PL c={app.webOrderingL} />}>
                <Route index element={<P c={app.webOrdering} />} />
                <Route path="zones" element={<P c={app.zones} />} />
              </Route>
              <Route path="marketplace" element={<P c={app.marketplace} />} />
              <Route path="reservations" element={<P c={app.reservations} />} />
              <Route path="account" element={<P c={app.account} />} />
              <Route path="subscription" element={<P c={app.subscription} />} />
              <Route path="channels/:store/:code" element={<P c={app.channel} />} />
              <Route path="catalog/items/:id" element={<P c={app.item} />} />
              <Route path="catalog/modifiers/:id" element={<P c={app.modifier} />} />
              <Route path="catalog/options/:id" element={<P c={app.option} />} />
              <Route path="catalog" element={<PL c={app.catalogL} />}>
                <Route index element={<Navigate to="items" replace />} />
                <Route path="items" element={<P c={app.items} />} />
                <Route path="combos" element={<P c={app.combos} />} />
                <Route path="categories" element={<P c={app.categories} />} />
                <Route path="modifiers" element={<P c={app.modifiers} />} />
                <Route path="variants" element={<Navigate to="/catalog/items" replace />} />
                <Route path="allergens" element={<P c={app.allergens} />} />
              </Route>
              <Route path="inventory" element={<PL c={app.inventoryL} />}>
                <Route index element={<Navigate to="items" replace />} />
                <Route path="items" element={<P c={app.invItems} />} />
                <Route path="categories" element={<P c={app.invCategories} />} />
                <Route path="stock" element={<P c={app.stock} />} />
                <Route path="suppliers" element={<P c={app.suppliers} />} />
                <Route path="warehouses" element={<P c={app.warehouses} />} />
                <Route path="order-transactions" element={<P c={app.orderTx} />} />
                {["po", "purchase-orders", "transfer-orders", "transfers", "production", "inventory-count", "spot-check", "count-sheets", "quantity-adjustments", "cost-adjustments"].map(r => <Route key={r} path={r} element={<P c={app.invDocs} />} />)}
              </Route>
              <Route path="inventory/items/:id" element={<P c={app.invItem} />} />
              <Route path="inventory/suppliers/:id" element={<P c={app.supplier} />} />
              <Route path="inventory/order-transactions/:id" element={<P c={app.orderTxOne} />} />
              <Route path="inventory/history" element={<P c={app.invHistory} />} />
              <Route path="inventory/purchases" element={<P c={app.purchases} />} />
              <Route path="inventory/:route/:id" element={<P c={app.invDoc} />} />
              <Route path="settings" element={<PL c={app.settingsL} />}>
                <Route index element={<Navigate to="general" replace />} />
                <Route path="general" element={<P c={app.general} />} />
                <Route path="stores" element={<P c={app.stores} />} />
                <Route path="users" element={<P c={app.users} />} />
                <Route path="taxes" element={<P c={app.taxes} />} />
                <Route path="payments" element={<P c={app.payments} />} />
                <Route path="devices" element={<P c={app.devices} />} />
                <Route path="zones" element={<Navigate to="/web-ordering/zones" replace />} />
                <Route path="brands" element={<P c={app.brands} />} />
                <Route path="roles" element={<P c={app.roles} />} />
                <Route path="charges" element={<P c={app.charges} />} />
                <Route path="applications" element={<P c={app.applications} />} />
                <Route path="reasons" element={<P c={app.reasons} />} />
                <Route path="tags" element={<P c={app.tags} />} />
                <Route path="currency" element={<P c={app.currency} />} />
                <Route path="kitchen-flows" element={<P c={app.kitchenFlows} />} />
              </Route>
              <Route path="team" element={<PL c={app.teamL} />}>
                <Route index element={<Navigate to="time-clock" replace />} />
                <Route path="time-clock" element={<P c={app.timeClock} />} />
                <Route path="requests" element={<P c={app.requests} />} />
                <Route path="schedule" element={<P c={app.schedule} />} />
                <Route path="payroll" element={<P c={app.payroll} />} />
                <Route path="documents" element={<P c={app.staffDocs} />} />
                <Route path="tasks" element={<P c={app.tasks} />} />
                <Route path="chat" element={<P c={app.teamChat} />} />
                <Route path="knowledge" element={<P c={app.knowledge} />} />
              </Route>
              <Route path="settings/devices/:id" element={<P c={app.device} />} />
              <Route path="settings/brands/:id" element={<P c={app.brand} />} />
              <Route path="settings/stores/:id" element={<P c={app.store} />} />
              <Route path="summary-cards" element={<P c={app.summaryCards} />} />
            </Route>
          </Route>
          <Route path="templates" element={<Home />} />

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
