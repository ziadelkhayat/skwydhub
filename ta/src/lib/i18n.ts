// The back office's language: English or Arabic (right to left), from the user's Account → Language (users.language, kept on this
// device as skwydLang). English text is the key: t("Call Center") gives the Arabic from ./ar when Arabic is on.
// Pages are translated one at a time (TRANSLATED): an Arabic user gets the frame (menu, top bar, search) and those pages in Arabic;
// the other pages keep English, left to right, inside the Arabic frame. Numbers keep the digits 0-9.
import { useSyncExternalStore } from "react";
import { AR } from "./ar";

export type Lang = "en" | "ar";
const KEY = "skwydLang";
const saved = (): Lang => { try { return localStorage.getItem(KEY) === "ar" ? "ar" : "en"; } catch { return "en"; } };
let LANG: Lang = saved();
const subs = new Set<() => void>();
// another app that is in one language throughout (the POS: the signed-in employee's Language), and whether it shows the
// menu's localized names (the employee's "Display localized names"); null: the back office, which goes page by page
let ALL = false, LOC: boolean | null = null;

/** the pages that are in Arabic so far (their path or the start of it) */
const TRANSLATED = ["/call-center", "/call-center-order", "/orders", "/order", "/customers", "/customer", "/", "/sales-reports", "/inventory-reports", "/business-reports", "/employee-reports", "/analysis-reports",
  "/users", "/roles", "/schedule", "/time-clock", "/requests", "/payroll", "/documents", "/team-chat", "/tasks", "/employee", "/reservations",
  "/products", "/categories", "/variants", "/modifiers", "/modifier-options", "/combos", "/allergens", "/branch-menu", "/item", "/modifier", "/option",
  "/discounts", "/loyalty", "/gift-cards", "/coupons", "/promotions",
  "/inv-items", "/inv-categories", "/suppliers", "/warehouses", "/inv-item", "/supplier", "/warehouse", "/inv-levels", "/inv-history", "/order-transactions", "/purchasing",
  "/quantity-adjustments", "/cost-adjustments", "/inventory-count", "/spot-check", "/po", "/purchase-orders", "/transfer-orders", "/transfers", "/production", "/count-sheets"];
export const translated = (path: string) => TRANSLATED.some(p => path === p || path.startsWith(p + "/"));

// the open page, read from the address (the back office uses hash routes: #/call-center?id=…), so it is right on the page's first draw;
// other apps (the POS) have no such route and stay English
const path = () => (location.hash.replace(/^#/, "").split("?")[0] || "/");
// the page's direction (html dir, which windows and menus opened over the page follow): right to left on a translated page only
function apply() { const r = document.documentElement, on = arPage(); r.lang = on ? "ar" : "en"; r.dir = on ? "rtl" : "ltr"; }
/** sets the page's direction once the open page changes (from the layout) */
export const setPagePath = () => apply();

/** switches the back office's language (Account → Language, or the user's saved one once it loads) */
export function setBoLang(l?: string | null) {
  const v: Lang = l === "ar" ? "ar" : "en"; try { localStorage.setItem(KEY, v); } catch { /* private mode */ }
  if (v === LANG) return; LANG = v; apply(); subs.forEach(f => f());
}
export const isAr = () => LANG === "ar";
/** re-renders when the language changes */
export const useLang = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => LANG, () => LANG);


/** Arabic on this page: the user's language is Arabic and the open page is translated. Pieces shared with other pages (and the POS) stay English there. */
export const arPage = () => LANG === "ar" && (ALL || translated(path()));

/** the POS: every screen in this language (and right to left in Arabic); localized: menu names in their localized (Arabic) form.
 *  Kept on this device (posLang), so the PIN screen stays in the language of the last employee who signed in. */
export function setAppLang(l?: string | null, localized?: boolean) {
  const v: Lang = l === "ar" ? "ar" : "en", loc = !!localized; try { localStorage.setItem("posLang", v + (loc ? ":loc" : "")); } catch { /* private mode */ }
  const same = ALL && v === LANG && loc === LOC; ALL = true; LANG = v; LOC = loc; apply(); if (!same) subs.forEach(f => f());
}
/** the POS's saved language, before anyone signs in */
export function initAppLang() { let s = ""; try { s = localStorage.getItem("posLang") || ""; } catch { /* private mode */ } setAppLang(s.split(":")[0], s.endsWith(":loc")); }
/** the language and localized-names setting together, for a key that redraws the POS when either changes */
export const useAppLang = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => LANG + (LOC ? ":loc" : ""), () => LANG);
const tx = (on: boolean, s: string, vars?: Record<string, string | number>) => {
  let r = on ? AR[s] ?? s : s;
  if (vars) for (const k in vars) r = r.split("{" + k + "}").join(String(vars[k]));
  return r;
};
/** a page's text: in Arabic on a translated page; {name} parts are filled from vars */
export const t = (s: string, vars?: Record<string, string | number>) => tx(arPage(), s, vars);
/** a word that means something else elsewhere (the "Void" button, not the "Void" status): the Arabic of "Void (action)" when the
 *  dictionary has that form, else the word as t() gives it */
export const tc = (s: string, ctx: string, vars?: Record<string, string | number>) => { const k = s + " (" + ctx + ")"; return arPage() && k in AR ? tx(true, k, vars) : t(s, vars); };
/** the frame's text (menu, top bar, search, account menu): always in the user's language */
export const tf = (s: string, vars?: Record<string, string | number>) => tx(LANG === "ar", s, vars);
/** the direction for Radix parts that set their own (tab rows, radio groups): a back office page follows its language (as t() does);
 *  other apps (the ordering site) follow the page's html dir */
export const uiDir = (): "rtl" | "ltr" => ((location.hash.startsWith("#/") ? arPage() : document.documentElement.dir === "rtl") ? "rtl" : "ltr");
/** text that must read left to right inside Arabic text (phone numbers, +961, dates like 02-03-2026): wrapped in invisible
 *  left-to-right isolate marks, so a right-to-left page doesn't reorder it (no effect on an English page) */
export const ltr = (s?: string | number | null) => (s == null || s === "" ? "" : "\u2066" + s + "\u2069");
/** dates and times in the user's language, with the digits 0-9 */
export const dLoc = () => (arPage() ? "ar-u-nu-latn" : "en-US");
/** a name from the menu or settings: the Arabic one (Name Localized) in Arabic when it is filled in, else the main one */
export const nm = (x?: object | null, frame?: boolean): string => {
  const r = (x || {}) as { name?: string | null; nameAr?: string | null; name_ar?: string | null }, ar = (r.nameAr || r.name_ar || "").trim();
  return ((LOC !== null ? LOC : frame ? LANG === "ar" : arPage()) && ar) || r.name || "";
};
