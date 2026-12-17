// Every address of the back office (App.tsx's routes), without the leading "/". The Next.js build (backoffice/) makes a page
// for each, so /next/orders opens on its own; backoffice/scripts/check-paths.mjs checks this list against App.tsx before it builds.
export const DOC_ROUTES = ["quantity-adjustments", "cost-adjustments", "inventory-count", "spot-check", "po", "purchase-orders", "transfer-orders", "transfers", "production", "count-sheets"];
export const RPT_ROUTES = ["sales-reports", "inventory-reports", "business-reports", "employee-reports", "analysis-reports"];
/** the list pages made from skwyd/crud/configs.tsx (CRUD), in its order */
export const CRUD_ROUTES = ["categories", "products", "combos", "modifiers", "modifier-options", "variants", "brands", "branches", "taxes", "tax-groups",
  "payment-methods", "order-sources", "inv-categories", "warehouses", "suppliers", "users", "roles", "inv-items", "charges"];
/** the other pages, as App.tsx lists them */
export const PAGE_ROUTES = ["orders", "customers", "reservations", "item", "order", "customer", "devices", "reasons", "tags", "discounts", "loyalty",
  "gift-cards", "coupons", "promotions", "online-ordering", "delivery-zones", "delivery-charges", "currency", "time-clock", "requests", "schedule",
  "payroll", "documents", "tasks", "knowledge", "call-center", "inv-levels", "inv-history", "order-transactions", "employee", "account",
  "subscription", "marketplace", "allergens", "branch-menu", "brand", "store", "team-chat", "applications", "modifier", "option", "supplier",
  "inv-item", "warehouse", "purchasing", "kitchen-flows", "call-center-order"];
export const ALL_ROUTES = [...PAGE_ROUTES, ...RPT_ROUTES, ...DOC_ROUTES, ...CRUD_ROUTES];
