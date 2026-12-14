// The ordering page's language: English or Arabic (right-to-left). The customer picks it (English / العربية in the header); until then
// the brand's default (Web Ordering → Appearance) is used. English text is the key: t("Book a table") gives the Arabic from ./ar when Arabic is on.
// Numbers and prices keep the digits 0-9 in both languages.
import { useSyncExternalStore } from "react";
import { AR } from "./ar";

export type Lang = "en" | "ar";
const KEY = "skwyd_lang";
const saved = (): Lang | null => { try { const v = localStorage.getItem(KEY); return v === "ar" || v === "en" ? v : null; } catch { return null; } };
let LANG: Lang = saved() || "en";
const subs = new Set<() => void>();

/** sets the page's lang and direction (html lang / dir) */
function apply() { const r = document.documentElement; r.lang = LANG; r.dir = LANG === "ar" ? "rtl" : "ltr"; }
/** the brand's default, used until the customer picks a language */
/** the brand's language, unless the customer picked one (force: the back office preview, which shows the setting being edited) */
export function langDefault(d?: string, force?: boolean) { if (force || !saved()) { LANG = d === "ar" ? "ar" : "en"; } apply(); subs.forEach(f => f()); }
/** the customer's pick, kept on this device */
export function setLang(l: Lang) { LANG = l; try { localStorage.setItem(KEY, l); } catch { /* private mode: for this visit only */ } apply(); subs.forEach(f => f()); }
export const isAr = () => LANG === "ar";
/** re-renders when the language changes */
export const useLang = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => LANG, () => LANG);

/** the text in the page's language; {name} parts are filled from v */
export function t(s: string, v?: Record<string, string | number>) {
  let r = LANG === "ar" ? AR[s] ?? s : s;
  if (v) for (const k in v) r = r.split("{" + k + "}").join(String(v[k]));
  return r;
}
/** a name or description entered in both languages (Name / Name Localized): the Arabic one when Arabic is on and it's filled in */
export const loc = (en?: string | null, ar?: string | null) => (LANG === "ar" && ar && ar.trim() ? ar : en || "");
/** the locale for dates and times: Arabic words with the digits 0-9 */
export const dLoc = () => (LANG === "ar" ? "ar-u-nu-latn" : "en-US");
/** an address label as saved (Home, Work, Other…, kept in English in the data), shown in the page's language; a name the customer typed stays as it is */
export const lbl = (s?: string | null) => (s && ["Home", "Work", "Other", "Address", "Current location", "Pinned location"].includes(s) ? t(s) : s || "");

/** a name from the back office: the Arabic one on the Arabic page when it is filled in, else the English one */
export const nm = (x?: { name?: string | null; name_ar?: string | null } | null): string => (isAr() && x?.name_ar?.trim()) || x?.name || "";
/** a product's description, the same way */
export const dsc = (x?: { description?: string | null; description_ar?: string | null } | null): string => (isAr() && x?.description_ar?.trim()) || x?.description || "";
