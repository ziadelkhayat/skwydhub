// Receipts and kitchen tickets (pos.html receiptText / kitchenText) sent as raw ESC/POS to the printers set in
// Devices → Printers (network printers, port 9100). In the web preview there is no printer: the text is returned to show.
import RawPrinter from "../../modules/raw-printer";
import type { Data, Row } from "./db";
import { DEC, lineNet, money2 } from "./pos";

export type Printer = { id: string; name: string; kind: "receipt" | "kitchen" | "order"; conn: string; ip?: string; copies?: number; on?: boolean; cats?: string[] };
export const printers = (device: Row): Printer[] => { const s = device.settings || {}; if (Array.isArray(s.printers)) return s.printers;
  const l: Printer[] = []; if (s.receiptPrinter) l.push({ id: "p_r", name: "Receipt printer", kind: "receipt", conn: "network", ip: s.receiptPrinter, copies: 1, on: true });
  if (s.kitchenPrinter) l.push({ id: "p_k", name: "Kitchen printer", kind: "kitchen", conn: "network", ip: s.kitchenPrinter, copies: 1, on: true, cats: [] }); return l; };

const APP_DEF = { rcptInvoice: true, rcptCustomer: true, rcptTax: true, rcptSource: false, showOrderNo: true, showSubtotal: true, phoneOnPickup: true, printLang: "main", kitchenSort: "added" };
export const appSet = (S: Data, brandId?: string) => ({ ...APP_DEF, ...(S.settings.find(x => x.id === "app") || {}), ...(S.settings.find(x => x.id === "brand_" + (brandId || "")) || {}) }) as any;
const modLines = (i: any, hideFree?: boolean): string[] => {
  if (Array.isArray(i.options) && i.options.length) { const t: { name: string; n: number }[] = []; i.options.forEach((x: any) => { if (hideFree && !+x.price && !String(x.id || "").startsWith("cmb:")) return; /* a combo's choices always show */ const f = t.find(y => y.name === x.name); if (f) f.n++; else t.push({ name: x.name, n: 1 }); });
    return [...t.map(x => (x.n > 1 ? x.n + "× " : "") + x.name), ...(i.note ? ["Note: " + i.note] : [])]; }
  return String(i.mods || "").split(" · ").flatMap(p => (p.startsWith("Note: ") ? [p] : p.split(", "))).map(x => x.trim()).filter(Boolean);
};
// widths count characters (code points), not UTF-16 units, so an emoji or a rare letter is never cut in half
const W = 32, len = (t: string) => Array.from(t).length, cut = (t: string, n: number) => Array.from(t).slice(0, Math.max(0, n)).join("");
const ctr = (t: string) => { const s = cut(t, W); return " ".repeat(Math.floor((W - len(s)) / 2)) + s; };
const row = (a: string, b: string) => { const s = cut(a, W - len(b) - 1); return s + " ".repeat(Math.max(1, W - len(b) - len(s))) + b; };
const when = (t: string) => { const d = new Date(t), z = (n: number) => String(n).padStart(2, "0"); return `${z(d.getDate())}-${z(d.getMonth() + 1)}-${d.getFullYear()} ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`; };
const inv = (n: any) => (n ? String(n).padStart(6, "0") : "");

export function receiptText(S: Data, branch: Row | null, o: Row) {
  const a = appSet(S, branch?.brandId), dec = DEC(S), co: any = S.settings.find(x => x.id === "company") || {}, sym = String(co.currencySymbol || co.currency || "USD").trim();
  const typ = o.type === "dinein" ? "In-Store" + (o.table ? " T" + o.table : "") : o.type === "pickup" || o.type === "takeaway" ? "Pickup" : "Delivery";
  const brand = (S.brands.find(b => b.id === branch?.brandId)?.name || "skwyd hub").toUpperCase(), net = (+o.total || 0) - (+o.tax || 0);
  const L: string[] = [ctr(brand), ctr(branch?.name || "")];
  String(a.receiptHeader || branch?.settings?.receiptHeader || "").split("\n").map(l => l.trim()).filter(Boolean).forEach(l => L.push(ctr(l)));
  const tax = branch?.taxNumber || co.taxNumber; if (tax) L.push(ctr("VAT No. " + tax)); if (branch?.phone) L.push(ctr("Tel " + branch.phone));
  L.push("");
  if (a.invoiceTitle && o.status !== "refund") L.push(ctr(a.invoiceTitle), "");
  if (o.status === "refund") L.push(ctr("*** REFUND ***"));
  L.push(a.showOrderNo === false ? typ : row("Order " + (o.no || "—"), typ));
  if (o.ref) L.push("Ref " + o.ref); if (a.rcptInvoice && o.invoiceNo) L.push("Check " + inv(o.invoiceNo));
  if (o.status === "refund" && o.invoiceRef) L.push("Refund of check " + inv(o.invoiceRef));
  if (a.rcptSource && o.source) L.push("Source: " + o.source); if (o.type === "dinein" && +o.guests) L.push("Guests: " + o.guests);
  if (a.rcptCustomer && (o.customerName || o.phone)) L.push([o.customerName, o.type === "pickup" && a.phoneOnPickup === false ? "" : o.phone].filter(Boolean).join(" · "));
  L.push(when(o.createdAt), "-".repeat(W));
  // item names in the receipt's print language (Brands → Settings → Receipt): main, localized, or both
  const names = (i: any) => { const ar = S.products.find(p => p.id === i.productId)?.nameAr; return a.printLang === "localized" ? [ar || i.name] : a.printLang === "both" && ar && ar !== i.name ? [i.name, ar] : [i.name]; };
  (o.items || []).forEach((i: any) => { if (i.voided) return; names(i).forEach((nm, k) => L.push(k ? cut("     " + nm, W) : row(i.qty + " x " + nm, lineNet(i).toFixed(dec)))); modLines(i, a.hideFreeMods).forEach(m => L.push(cut("   - " + m, W))); if (+i.disc) L.push("  discount -" + (+i.disc).toFixed(dec)); });
  L.push("-".repeat(W));
  if (+o.discount) L.push(row(o.promo?.name ? cut(String(o.promo.name), 22) : o.discountType === "amt" ? "Discount" : "Discount " + o.discountPct + "%", "-" + (+o.discount).toFixed(dec)));
  (o.charges || []).filter((c: any) => +c.amount).forEach((c: any) => L.push(row(c.name, (+c.amount).toFixed(dec))));
  // Subtotal + Delivery + Tax + Rounding = TOTAL
  const fee = +o.deliveryFee || 0, rd = +(o.payment?.rounding ?? o.rounding) || 0;
  if (a.showSubtotal !== false) L.push(row("Subtotal", (net - fee - rd).toFixed(dec)));
  if (fee) L.push(row("Delivery", fee.toFixed(dec)));
  if (a.rcptTax) L.push(row("Tax", (+o.tax || 0).toFixed(dec)));
  if (rd) L.push(row("Rounding", rd.toFixed(dec)));
  L.push(row("TOTAL " + sym, (+o.total || 0).toFixed(dec)));
  const t2 = money2(S, +o.total || 0); if (t2) L.push(row("", "= " + t2));
  if (o.payment) { const p = o.payment; L.push(row((o.status === "refund" ? "Refunded (" : "Paid (") + p.method + ")", Math.abs(+p.tendered || 0).toFixed(dec))); if (+p.change) L.push(row("Change", (+p.change).toFixed(dec))); }
  if (o.receiptNotes) L.push("", ...String(o.receiptNotes).split("\n").map(l => cut(l.trim(), W)).filter(Boolean));
  L.push("", ...String(a.receiptFooter || branch?.settings?.receiptFooter || "Thank you!").split("\n").map(l => l.trim()).filter(Boolean).map(ctr));
  return L.join("\n");
}
// kitchen ticket: big order number, type, time, then each item with its modifiers (no prices)
export function kitchenText(o: Row, S?: Data, brandId?: string) {
  const typ = o.type === "dinein" ? "IN-STORE" + (o.table ? " T" + o.table : "") : o.type === "pickup" || o.type === "takeaway" ? "PICKUP" : "DELIVERY";
  const L = [ctr("KITCHEN"), ctr("ORDER #" + (o.no || "—")), ctr(typ), ...(o.ref ? [ctr(o.ref)] : []), ...(o.source && o.channel !== "pos" ? [ctr(o.source)] : []), when(o.createdAt), "=".repeat(W)];
  const rank = (i: any) => { const c = S?.categories.find(c => c.id === S.products.find(p => p.id === i.productId)?.categoryId); return c?.sort ?? 999; };
  const its = S && appSet(S, brandId).kitchenSort === "category" ? [...(o.items || [])].sort((a: any, b: any) => rank(a) - rank(b)) : (o.items || []);   // Brands → Settings: kitchen ticket by category
  its.forEach((i: any) => { L.push(cut(i.qty + " x " + i.name, W)); modLines(i).forEach(m => L.push(cut("   - " + m, W))); });
  L.push("=".repeat(W)); if (o.notes) L.push("NOTE: " + o.notes);
  return L.join("\n");
}
// a kitchen printer can be limited to some categories: it gets only those items
export function printerHas(S: Data, pr: Printer, it: any) {
  if (!(pr.cats || []).length) return true;
  const p = S.products.find(x => x.id === it.productId), root = p && (S.products.find(x => (x.variants || []).some((v: any) => v.productId === p.id)) || p);
  return (pr.cats || []).some(cid => { const c = S.categories.find(x => x.id === cid); if (!c || !root) return false; return c.channel ? (c.productIds || []).some((id: string) => id === root.id || id === p!.id) : root.categoryId === c.id; });
}
const b64 = (bytes: number[]) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.slice(i, i + 0x8000)); return btoa(s); };
// receipt printers don't read UTF-8: the text goes out in code page Windows-1252 (selected with ESC t 16), one byte a character.
// A line with letters the page doesn't have (Arabic, …) is drawn as a picture by the app and printed as that (ESC/POS raster);
// only where that isn't possible do those letters print as "?".
const CP1252: Record<number, number> = { 0x20ac: 0x80, 0x201a: 0x82, 0x192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x2c6: 0x88, 0x2030: 0x89, 0x160: 0x8a, 0x2039: 0x8b, 0x152: 0x8c, 0x17d: 0x8e,
  0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2dc: 0x98, 0x2122: 0x99, 0x161: 0x9a, 0x203a: 0x9b, 0x153: 0x9c, 0x17e: 0x9e, 0x178: 0x9f };
const simple = (t: string) => t.replace(/[\u00a0\u2007\u2009\u202f]/g, " ").replace(/×/g, "x").replace(/[\u2010-\u2015\u2212]/g, "-");   // the spaces times are written with become plain spaces, dashes a hyphen
const cp1252 = (t: string) => Array.from(simple(t)).map(ch => { const c = ch.codePointAt(0)!; return c < 0x80 || (c >= 0xa0 && c <= 0xff) ? c : CP1252[c] ?? 0x3f; });
const fits = (t: string) => Array.from(simple(t)).every(ch => { const c = ch.codePointAt(0)!; return c < 0x80 || (c >= 0xa0 && c <= 0xff) || CP1252[c] != null; });
const unb64 = (s: string) => { const b = atob(s), out: number[] = new Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
const DOTS = W * 12;   // the printer's font is 12 dots wide: a picture line is as wide as the text lines
export async function escpos(text: string, copies = 1) {
  const body: number[] = [];
  for (const ln of text.replace(/\r/g, "").split("\n")) {
    if (!fits(ln) && RawPrinter?.raster) { try { body.push(...unb64(await RawPrinter.raster(ln, DOTS, W))); continue; } catch { /* printed as text below */ } }
    body.push(...cp1252(ln), 0x0a);
  }
  const one = [0x1b, 0x40, 0x1b, 0x74, 16, ...body, 0x0a, 0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00];
  const all: number[] = []; for (let k = 0; k < Math.max(1, copies); k++) all.push(...one); return b64(all);
}

// send a job to every printer of its kind; returns the problems (empty = printed) or, with no native printer, the text to show.
// none: no printer takes any of these items (kitchen printers limited to other categories), so nothing was printed
export async function printJob(device: Row, kind: "receipt" | "kitchen", make: (pr: Printer) => string | null): Promise<{ bad: string[]; preview?: string; n: number; none?: boolean }> {
  const list = printers(device).filter(x => x.on !== false && (x.kind === kind || (kind === "receipt" && x.kind === "order")));
  if (!list.length) return { bad: ["No printer available. Add one in the back office: Manage → Devices → this device → Printers."], n: 0 };
  const jobs = list.map(pr => [pr, make(pr)] as const).filter(([, t]) => t);
  if (!jobs.length) return { bad: [], n: 0, none: true };
  if (!RawPrinter) return { bad: [], preview: jobs.map(([, t]) => t).join("\n\n"), n: 0 };
  const bad: string[] = [];
  for (const [pr, t] of jobs) {
    if (pr.conn !== "network") { bad.push(`${pr.name}: ${pr.conn === "bluetooth" ? "Bluetooth" : pr.conn === "usb" ? "USB" : "built-in"} printers aren't supported yet (use a network printer)`); continue; }
    if (!String(pr.ip || "").trim()) { bad.push(`${pr.name}: no IP address set`); continue; }
    const [host, port] = String(pr.ip).trim().split(":");
    let ok = false; try { ok = await RawPrinter.print(host, +port || 9100, await escpos(t!, pr.copies || 1), 5000); } catch { /* told below */ }
    if (!ok) bad.push(`${pr.name} (${pr.ip}) didn't print. Check it's on, has paper and is on the same network.`);
  }
  return { bad, n: jobs.length };
}
