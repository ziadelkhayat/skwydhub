// Receipts and kitchen tickets (pos.html receiptText / kitchenText) sent as raw ESC/POS to the printers set in
// Devices → Printers (network printers, port 9100). In the web preview there is no printer: the text is returned to show.
import RawPrinter from "./rawPrinter";
import type { Data, Row } from "./db";
import { DEC, lineNet, money2 } from "./pos";

export type Printer = { id: string; name: string; kind: "receipt" | "kitchen" | "order"; conn: string; ip?: string; copies?: number; on?: boolean; cats?: string[] };
export const printers = (device: Row): Printer[] => { const s = device.settings || {}; if (Array.isArray(s.printers)) return s.printers;
  const l: Printer[] = []; if (s.receiptPrinter) l.push({ id: "p_r", name: "Receipt printer", kind: "receipt", conn: "network", ip: s.receiptPrinter, copies: 1, on: true });
  if (s.kitchenPrinter) l.push({ id: "p_k", name: "Kitchen printer", kind: "kitchen", conn: "network", ip: s.kitchenPrinter, copies: 1, on: true, cats: [] }); return l; };

const APP_DEF = { rcptInvoice: true, rcptCustomer: true, rcptTax: true, rcptSource: false, showOrderNo: true, showSubtotal: true, phoneOnPickup: true, printLang: "main", kitchenSort: "added" };
export const appSet = (S: Data, brandId?: string) => ({ ...APP_DEF, ...(S.settings.find(x => x.id === "app") || {}), ...(S.settings.find(x => x.id === "brand_" + (brandId || "")) || {}) }) as any;
export const modLines = (i: any, hideFree?: boolean): string[] => {
  if (Array.isArray(i.options) && i.options.length) { const t: { name: string; n: number }[] = []; i.options.forEach((x: any) => { if (hideFree && !+x.price && !String(x.id || "").startsWith("cmb:")) return; /* a combo's choices always show */ const f = t.find(y => y.name === x.name); if (f) f.n++; else t.push({ name: x.name, n: 1 }); });
    return [...t.map(x => (x.n > 1 ? x.n + "× " : "") + x.name), ...(i.note ? ["Note: " + i.note] : [])]; }
  return String(i.mods || "").split(" · ").flatMap(p => (p.startsWith("Note: ") ? [p] : p.split(", "))).map(x => x.trim()).filter(Boolean);
};
// widths counted in characters (code points), the way the printer prints them: one byte each
const len = (t: string) => Array.from(t).length, cut = (t: string, n: number) => Array.from(t).slice(0, Math.max(0, n)).join("");
const W = 32, ctr = (t: string) => { const c = cut(t, W); return " ".repeat(Math.floor((W - len(c)) / 2)) + c; },
  row = (a: string, b: string) => { const c = cut(a, W - len(b) - 1); return c + " ".repeat(Math.max(1, W - len(b) - len(c))) + b; };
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
  const fee = +o.deliveryFee || 0, rnd = +(o.payment?.rounding ?? o.rounding) || 0;
  if (a.showSubtotal !== false) L.push(row("Subtotal", (net - fee - rnd).toFixed(dec)));
  if (fee) L.push(row("Delivery", fee.toFixed(dec)));
  if (a.rcptTax) L.push(row("Tax", (+o.tax || 0).toFixed(dec)));
  if (rnd) L.push(row("Rounding", rnd.toFixed(dec)));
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
  // courses (dine in): the items course by course, each course under its own heading
  const crs = its.some((i: any) => (+i.course || 1) > 1), byC = crs ? [...its].sort((a: any, b: any) => (+a.course || 1) - (+b.course || 1)) : its;
  let lastC = 0;
  byC.forEach((i: any) => { const c = +i.course || 1; if (crs && c !== lastC) { lastC = c; L.push(ctr("-- COURSE " + c + " --")); }
    L.push(cut(i.qty + " x " + i.name + (i.seat ? " (Seat " + i.seat + ")" : ""), W)); modLines(i).forEach(m => L.push(cut("   - " + m, W))); });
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
// receipt printers don't read UTF-8: the text goes out in the Windows-1252 code page (selected with ESC t 16), one byte a character.
// The spaces times are written with become plain spaces, × an x, dashes a hyphen; anything else outside the page prints as "?".
// A line with letters the page doesn't have (Arabic, …) is drawn as a picture in the browser and printed as that (ESC/POS raster).
const HI = "€?‚ƒ„…†‡ˆ‰Š‹Œ?Ž??‘’“”•–—˜™š›œ?žŸ";   // Windows-1252 0x80–0x9F ("?" = unused)
const norm = (t: string) => Array.from(t.replace(/[\u00a0\u2007\u2009\u202f]/g, " ").replace(/×/g, "x").replace(/[\u2010-\u2015\u2212]/g, "-"));
const cp1252 = (t: string) => norm(t).map(c => {
  const n = c.codePointAt(0)!, k = HI.indexOf(c); return n < 0x80 || (n >= 0xa0 && n <= 0xff) ? n : k >= 0 ? 0x80 + k : 0x3f; });
const fits = (t: string) => { const ch = norm(t); return cp1252(t).every((b, i) => b !== 0x3f || ch[i] === "?"); };   // every letter is on the code page
const DOTS = W * 12;   // the printer's font is 12 dots wide: a picture line is as wide as the text lines
// one line as a picture, keeping the receipt's layout: its leading spaces, a centred line centred, an amount after 2+ spaces at the right edge
function raster(line: string): number[] | null {
  const cw = DOTS / W, px = cw * 2, h = Math.ceil(px * 1.3) + 4;
  const cv = document.createElement("canvas"); cv.width = DOTS; cv.height = h;
  const c = cv.getContext("2d"); if (!c) return null;
  c.fillStyle = "#fff"; c.fillRect(0, 0, DOTS, h); c.fillStyle = "#000"; c.textBaseline = "alphabetic"; c.font = `${px}px sans-serif`;
  const y = Math.round(px + 2), body = line.trimEnd(), lead = body.length - body.trimStart().length;
  const put = (t: string, x: number, end: number) => { const w = c.measureText(t).width, k = w > end - x && w > 0 ? Math.max(0.6, (end - x) / w) : 1;
    c.save(); c.beginPath(); c.rect(x, 0, end - x, h); c.clip(); c.translate(x, 0); c.scale(k, 1); c.fillText(t, 0, y); c.restore(); };
  const m = body.match(/^(.*\S)\s{2,}(\S+)$/);
  if (m) { const rw = c.measureText(m[2]).width; c.fillText(m[2], DOTS - rw, y); put(m[1].trimStart(), lead * cw, DOTS - rw - cw); }
  else { const t = body.trim(), centred = lead > 0 && Math.abs(lead - Math.floor((W - Array.from(t).length) / 2)) <= 1;
    put(t, Math.min(centred ? Math.max(0, (DOTS - c.measureText(t).width) / 2) : lead * cw, DOTS - cw), DOTS); }
  const wb = DOTS / 8, px8 = c.getImageData(0, 0, DOTS, h).data, out = [0x1d, 0x76, 0x30, 0, wb & 0xff, wb >> 8, h & 0xff, h >> 8];
  for (let r = 0; r < h; r++) for (let b = 0; b < wb; b++) { let v = 0;
    for (let k = 0; k < 8; k++) { const i = (r * DOTS + b * 8 + k) * 4; if (px8[i] * 0.299 + px8[i + 1] * 0.587 + px8[i + 2] * 0.114 < 128) v |= 0x80 >> k; }
    out.push(v); }
  return out;
}
function escpos(text: string, copies = 1) {
  const body: number[] = [];
  for (const ln of text.replace(/\r/g, "").split("\n")) { let pic: number[] | null = null; if (!fits(ln)) try { pic = raster(ln); } catch { /* printed as text */ } if (pic) body.push(...pic); else body.push(...cp1252(ln), 0x0a); }
  const one = [0x1b, 0x40, 0x1b, 0x74, 16, ...body, 0x0a, 0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00];
  const all: number[] = []; for (let k = 0; k < Math.max(1, copies); k++) all.push(...one); return b64(all);
}

// send a job to every printer of its kind; returns the problems (empty = printed) or, with no native printer, the text to show
export async function printJob(device: Row, kind: "receipt" | "kitchen", make: (pr: Printer) => string | null): Promise<{ bad: string[]; preview?: string; n: number; none?: boolean }> {
  const list = printers(device).filter(x => x.on !== false && (x.kind === kind || (kind === "receipt" && x.kind === "order")));
  if (!list.length) return { bad: ["No printer available. Add one in the back office: Manage → Devices → this device → Printers."], n: 0 };
  const jobs = list.map(pr => [pr, make(pr)] as const).filter(([, t]) => t);
  if (!jobs.length) return { bad: [], n: 0, none: true };   // no printer takes any of these items (kitchen printers limited to other categories)
  if (!RawPrinter) return { bad: [], preview: jobs.map(([, t]) => t).join("\n\n"), n: 0 };
  const bad: string[] = [];
  for (const [pr, t] of jobs) {
    if (pr.conn !== "network") { bad.push(`${pr.name}: ${pr.conn === "bluetooth" ? "Bluetooth" : pr.conn === "usb" ? "USB" : "built-in"} printers aren't supported yet (use a network printer)`); continue; }
    if (!String(pr.ip || "").trim()) { bad.push(`${pr.name}: no IP address set`); continue; }
    const [host, port] = String(pr.ip).trim().split(":");
    let ok = false; try { ok = await RawPrinter.print(host, +port || 9100, escpos(t!, pr.copies || 1), 5000); } catch { /* told below */ }
    if (!ok) bad.push(`${pr.name} (${pr.ip}) didn't print. Check it's on, has paper and is on the same network.`);
  }
  return { bad, n: jobs.length };
}
