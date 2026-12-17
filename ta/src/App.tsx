import { RiLoader2Fill } from "@remixicon/react";
import AppLayout from "@/components/layout/app-layout";
import { useAuth } from "@/lib/auth-context";
import { ConfirmHost } from "@/skwyd/ui/confirm";
import SignInPage from "@/skwyd/pages/SignIn";
import { Toaster } from "@/skwyd/ui/toast";
import NotMoved from "@/skwyd/pages/NotMoved";
import KitchenFlowsPage from "@/skwyd/pages/KitchenFlows";
import ReservationsPage from "@/skwyd/pages/Reservations";
import { CRUD } from "@/skwyd/crud/configs";
import { CRUD_ROUTES, DOC_ROUTES, RPT_ROUTES } from "./paths";
import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from "react";
import { refresh } from "@/lib/db";

// every page module is listed here: it loads when the page is opened, and all of them are fetched quietly in the background
// after sign-in, so moving from page to page doesn't wait for a download
const loaders: (() => Promise<unknown>)[] = [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function L<T extends ComponentType<any>>(f: () => Promise<{ default: T }>) { loaders.push(f); return lazy(f); }
let warmed = false;
function warm() {
  if (warmed) return; warmed = true;
  // the lists nearly every page needs (brands, stores, settings) first, then the page files one after the other
  for (const c of ["brands", "branches", "settings"]) refresh(c);
  let i = 0; const next = () => { if (i >= loaders.length) return; loaders[i++]().catch(() => {}).finally(() => setTimeout(next, 60)); };
  next();
}

// every page loads only when it is opened (smaller first download, faster on phones)
const CrudPage = L(() => import("@/skwyd/crud/CrudPage"));
const TaxesGroups = L(() => import("@/skwyd/pages/TaxesGroups"));
const ModifiersPage = L(() => import("@/skwyd/pages/ModifiersPage"));
const ToOptions = L(() => import("@/skwyd/pages/ModifiersPage").then(m => ({ default: m.ToOptions })));
const Dashboard = L(() => import("@/skwyd/pages/Dashboard"));
const OrdersPage = L(() => import("@/skwyd/pages/Orders"));
const CustomersPage = L(() => import("@/skwyd/pages/Customers"));
const ItemPage = L(() => import("@/skwyd/pages/ItemPage"));
const OrderPage = L(() => import("@/skwyd/pages/OrderPage"));
const CustomerPage = L(() => import("@/skwyd/pages/CustomerPage"));
const DevicesPage = L(() => import("@/skwyd/pages/Devices"));
const DiscountsPage = L(() => import("@/skwyd/pages/Discounts"));
const PromotionsPage = L(() => import("@/skwyd/pages/Promotions"));
const WebOrderingPage = L(() => import("@/skwyd/pages/WebOrdering"));
const DeliveryZonesPage = L(() => import("@/skwyd/pages/DeliveryZones"));
const DeliveryChargesPage = L(() => import("@/skwyd/pages/DeliveryCharges"));
const CurrencyPage = L(() => import("@/skwyd/pages/Currency"));
const RequestsPage = L(() => import("@/skwyd/pages/Team").then(m => ({ default: m.RequestsPage })));
const TimeClockPage = L(() => import("@/skwyd/pages/Team").then(m => ({ default: m.TimeClockPage })));
const SchedulePage = L(() => import("@/skwyd/pages/Schedule"));
const PayrollPage = L(() => import("@/skwyd/pages/Payroll"));
const StaffDocsPage = L(() => import("@/skwyd/pages/StaffDocs"));
const TasksPage = L(() => import("@/skwyd/pages/Tasks"));
const KnowledgePage = L(() => import("@/skwyd/pages/Knowledge"));
const InvDocsPage = L(() => import("@/skwyd/pages/InvDocs"));
const CallCenterPage = L(() => import("@/skwyd/pages/CallCenter"));
const CallCenterOrderPage = L(() => import("@/skwyd/pages/CallCenterOrder").then(m => ({ default: m.CallCenterOrderPage })));
const ReportsPage = L(() => import("@/skwyd/pages/Reports"));
const OrderTxPage = L(() => import("@/skwyd/pages/OrderTx"));
const EmployeePage = L(() => import("@/skwyd/pages/Employee"));
const SalesChannelsPage = L(() => import("@/skwyd/pages/SalesChannels"));
const BrandPage = L(() => import("@/skwyd/pages/Brand"));
const StorePage = L(() => import("@/skwyd/pages/Store"));
const ApplicationsPage = L(() => import("@/skwyd/pages/TeamChat").then(m => ({ default: m.ApplicationsPage })));
const TeamChatPage = L(() => import("@/skwyd/pages/TeamChat").then(m => ({ default: m.TeamChatPage })));
const InvItemPage = L(() => import("@/skwyd/pages/Details").then(m => ({ default: m.InvItemPage })));
const ModifierPage = L(() => import("@/skwyd/pages/Details").then(m => ({ default: m.ModifierPage })));
const OptionPage = L(() => import("@/skwyd/pages/Details").then(m => ({ default: m.OptionPage })));
const SupplierPage = L(() => import("@/skwyd/pages/Details").then(m => ({ default: m.SupplierPage })));
const WarehousePage = L(() => import("@/skwyd/pages/Details").then(m => ({ default: m.WarehousePage })));
const AccountPage = L(() => import("@/skwyd/pages/Account").then(m => ({ default: m.AccountPage })));
const MarketplacePage = L(() => import("@/skwyd/pages/Account").then(m => ({ default: m.MarketplacePage })));
const SubscriptionPage = L(() => import("@/skwyd/pages/Account").then(m => ({ default: m.SubscriptionPage })));
const InvHistoryPage = L(() => import("@/skwyd/pages/InvReports").then(m => ({ default: m.InvHistoryPage })));
const InvLevelsPage = L(() => import("@/skwyd/pages/InvReports").then(m => ({ default: m.InvLevelsPage })));
const PurchasingReportPage = L(() => import("@/skwyd/pages/InvReports").then(m => ({ default: m.PurchasingReportPage })));
const CouponsPage = L(() => import("@/skwyd/pages/Marketing").then(m => ({ default: m.CouponsPage })));
const GiftCardsPage = L(() => import("@/skwyd/pages/Marketing").then(m => ({ default: m.GiftCardsPage })));
const LoyaltyPage = L(() => import("@/skwyd/pages/Marketing").then(m => ({ default: m.LoyaltyPage })));
const ReasonsPage = L(() => import("@/skwyd/pages/Lists").then(m => ({ default: m.ReasonsPage })));
const TagsPage = L(() => import("@/skwyd/pages/Lists").then(m => ({ default: m.TagsPage })));
const AllergensPage = L(() => import("@/skwyd/pages/Lists").then(m => ({ default: m.AllergensPage })));
// the addresses of the inventory document lists and the report hubs (InvDocs DOC_KINDS, Reports RPT_HUB)
import { Navigate, Route, Routes, useLocation } from "react-router";
import { Blocked, Locked } from "@/lib/access";
import { useAccess, useSub } from "@/lib/access-lib";
import { useBoLang } from "@/lib/use-bo-lang";

// Skwyd Hub back office on Tremor Raw (the project started from the TailAdmin template). Addresses with no page show NotMoved.
// The Vite build renders <BackOffice><PageRoutes /></BackOffice>; the Next.js one (backoffice/) keeps BackOffice in its layout
// and renders PageRoutes, or a page of its own (the Summary), inside it.
export default function App() {
  return <BackOffice><PageRoutes /></BackOffice>;
}

/** full-screen pages: no sidebar or header, the same permissions */
const FULL = ["/call-center-order"];

/** sign-in, then the frame (menu, header, the page's permission check) around the page given */
export function BackOffice({ children }: { children: ReactNode }) {
  const { staff, loading, message } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-white dark:bg-gray-900"><RiLoader2Fill role="status" aria-label="Loading" className="size-10 shrink-0 animate-spin text-blue-500" /></div>;
  if (!staff) return <SignInPage message={message} />;
  return <Gate>{children}</Gate>;
}
function Gate({ children }: { children: ReactNode }) {
  const { staff } = useAuth(), sub = useSub(), { pathname } = useLocation();
  useEffect(() => { const w = window as any, id = w.requestIdleCallback ? w.requestIdleCallback(warm, { timeout: 3000 }) : setTimeout(warm, 1500); return () => { if (w.cancelIdleCallback) w.cancelIdleCallback(id); else clearTimeout(id); }; }, []);
  if (!staff!.viewAs && (staff!.locked || sub?.state === "locked")) return <Locked />;
  return (
    <>
      {FULL.includes(pathname) ? <FullScreen>{children}</FullScreen> : <AppLayout>{children}</AppLayout>}
      <Toaster />
      <ConfirmHost />
    </>
  );
}

/** every page of the back office, by address (inside BackOffice) */
export function PageRoutes() {
  return (
    <Routes>
      <Route index element={<Dashboard />} />
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/customers" element={<CustomersPage />} />
      <Route path="/reservations" element={<ReservationsPage />} />
      <Route path="/item" element={<ItemPage />} />
      <Route path="/order" element={<OrderPage />} />
      <Route path="/customer" element={<CustomerPage />} />
      <Route path="/devices" element={<DevicesPage />} />
      <Route path="/reasons" element={<ReasonsPage />} />
      <Route path="/tags" element={<TagsPage />} />
      <Route path="/discounts" element={<DiscountsPage />} />
      <Route path="/loyalty" element={<LoyaltyPage />} />
      <Route path="/gift-cards" element={<GiftCardsPage />} />
      <Route path="/coupons" element={<CouponsPage />} />
      <Route path="/promotions" element={<PromotionsPage />} />
      <Route path="/online-ordering" element={<WebOrderingPage />} />
      <Route path="/delivery-zones" element={<DeliveryZonesPage />} />
      <Route path="/delivery-charges" element={<DeliveryChargesPage />} />
      <Route path="/currency" element={<CurrencyPage />} />
      <Route path="/time-clock" element={<TimeClockPage />} />
      <Route path="/requests" element={<RequestsPage />} />
      <Route path="/schedule" element={<SchedulePage />} />
      <Route path="/payroll" element={<PayrollPage />} />
      <Route path="/documents" element={<StaffDocsPage />} />
      <Route path="/tasks" element={<TasksPage />} />
      <Route path="/knowledge" element={<KnowledgePage />} />
      <Route path="/call-center" element={<CallCenterPage />} />
      <Route path="/inv-levels" element={<InvLevelsPage />} />
      <Route path="/inv-history" element={<InvHistoryPage />} />
      <Route path="/order-transactions" element={<OrderTxPage />} />
      <Route path="/employee" element={<EmployeePage />} />
      <Route path="/account" element={<AccountPage />} />
      <Route path="/subscription" element={<SubscriptionPage />} />
      <Route path="/marketplace" element={<MarketplacePage />} />
      <Route path="/allergens" element={<AllergensPage />} />
      <Route path="/branch-menu" element={<SalesChannelsPage />} />
      <Route path="/brand" element={<BrandPage />} />
      <Route path="/store" element={<StorePage />} />
      <Route path="/team-chat" element={<TeamChatPage />} />
      <Route path="/applications" element={<ApplicationsPage />} />
      <Route path="/modifier" element={<ModifierPage />} />
      <Route path="/option" element={<OptionPage />} />
      <Route path="/supplier" element={<SupplierPage />} />
      <Route path="/inv-item" element={<InvItemPage />} />
      <Route path="/warehouse" element={<WarehousePage />} />
      <Route path="/purchasing" element={<PurchasingReportPage />} />
      <Route path="/kitchen-flows" element={<KitchenFlowsPage />} />
      {RPT_ROUTES.map(k => <Route key={k} path={"/" + k} element={<ReportsPage />} />)}
      {DOC_ROUTES.map(k => <Route key={k} path={"/" + k} element={<InvDocsPage />} />)}
      {CRUD_ROUTES.map(k => <Route key={k} path={"/" + k} element={k === "taxes" ? <TaxesGroups /> : k === "modifiers" ? <ModifiersPage /> : k === "modifier-options" ? <ToOptions /> : k === "tax-groups" ? <Navigate to="/taxes" replace /> : <CrudPage key={k} cfg={CRUD[k]} />} />)}
      <Route path="/call-center-order" element={<CallCenterOrderPage />} />
      <Route path="*" element={<NotMoved />} />
    </Routes>
  );
}

function FullScreen({ children }: { children: ReactNode }) {
  const { pathname } = useLocation(), acc = useAccess(), lang = useBoLang(pathname);
  return <div key={lang} className="min-h-dvh bg-gray-50 p-3 md:p-4 dark:bg-gray-900">{!acc.ready ? null : acc.canOpen(pathname)
    ? <Suspense fallback={<div className="flex justify-center py-20"><RiLoader2Fill role="status" aria-label="Loading" className="size-8 shrink-0 animate-spin text-blue-500" /></div>}>{children}</Suspense> : <Blocked path={pathname} />}</div>;
}
