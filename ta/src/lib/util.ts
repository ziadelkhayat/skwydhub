import { peek } from "./db";
const isBo = () => typeof document !== "undefined" && document.documentElement.classList.contains("bo");
const p2 = (n: number) => String(n).padStart(2, "0");
/** a date: yyyy-mm-dd in the back office (as the Foodics Console writes it), dd-mm-yyyy elsewhere */
export const fmtDate = (v?: string | null) => { if (!v) return "—"; const d = new Date(v); return isNaN(+d) ? "—" : isBo() ? `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` : `${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()}`; };
export const ls = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off */ } },
};
/** company settings (currency, decimals) like the current portal */
export const coSet = (): any => peek("settings").find(r => r.id === "company") || {};
/** the decimals prices and totals are shown and rounded to (the company's currency setting; 2 when not set) */
export const priceDec = (c: any = coSet()) => c.priceDecimals === 0 || c.priceDecimals === "0" ? 0 : +c.priceDecimals || 2;
export const money = (n: any) => { const c = coSet(); const dec = priceDec(c);
  const sym = String(c.currencySymbol || "").trim() || c.currency || "USD"; const v = (+n || 0).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return /[\p{L}.]$/u.test(sym) ? sym + " " + v : sym + v; };
/** a date and time: "December 14, 07:04pm" in the back office (as the Foodics Console writes it), "14-12-2026 7:04 PM" elsewhere */
export const fmtDateTime = (v?: string | null) => { if (!v) return "—"; const d = new Date(v); if (isNaN(+d)) return "—";
  if (isBo()) { const h = d.getHours() % 12 || 12; return `${d.toLocaleString("en-US", { month: "long" })} ${d.getDate()}, ${p2(h)}:${p2(d.getMinutes())}${d.getHours() < 12 ? "am" : "pm"}`; }
  return fmtDate(v) + " " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); };
export const sym = () => { const c = coSet(); return String(c.currencySymbol || "").trim() || c.currency || "USD"; };

// Detail pages (orders, customers, items…): a list and its record page count as one page (Orders ↔ an order, Items ↔ an item…).
const FAMILY: string[][] = [["/orders", "/order"], ["/customers", "/customer"], ["/products", "/item"], ["/branches", "/store"], ["/users", "/employee"], ["/brands", "/brand"],
  ["/modifiers", "/modifier", "/modifier-options", "/option"], ["/suppliers", "/supplier"], ["/inv-items", "/inv-item"], ["/warehouses", "/warehouse"], ["/call-center", "/call-center-order"],
  ["/inventory-reports", "/inv-levels", "/inv-history", "/purchasing"], ["/companies", "/company"]];
const familyOf = (path: string) => { const base = (path.split("?")[0] || "/").replace(/\/$/, "") || "/"; return (FAMILY.find(f => f.includes(base)) || [base])[0]; };
/** is `path` part of the page that is open now? */
export const samePage = (path: string) => familyOf(path.startsWith("/") ? path : "/" + path) === familyOf(location.hash.replace(/^#/, "") || "/");
/** the back office opens every page in this window, as the Foodics Console does (html.bo, set in main.tsx); elsewhere a page outside the open one opens in a new window */
export const inPlace = () => typeof document !== "undefined" && document.documentElement.classList.contains("bo");
/** go to a page: in this window in the back office or when it belongs to the page that is open, otherwise in a new window (the page you are on stays open) */
export const openWin = (path: string) => { const p = path.startsWith("/") ? path : "/" + path;
  if (inPlace() || samePage(p)) location.hash = p; else window.open(location.pathname + location.search + "#" + p, "_blank", "noopener"); };
/** the time now as an ISO string, for records being saved (in handlers, never while rendering) */
export const isoNow = () => new Date().toISOString();
/** the order Array.prototype.sort() uses without a compare function (by the values' text) */
export const textCmp = (a: unknown, b: unknown) => { const x = String(a), y = String(b); return x < y ? -1 : x > y ? 1 : 0; };
/** the time now in milliseconds, for handlers (never while rendering) */
export const nowMs = () => Date.now();
/** set a ref reached through an object (the order state hands its refs to the screens) */
export const setRef = <T,>(r: { current: T }, v: T) => { r.current = v; };
