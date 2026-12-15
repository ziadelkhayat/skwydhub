// Receipts and kitchen tickets (pos.html receiptText / kitchenText) sent as raw ESC/POS to the printers set in
// Devices → Printers (network printers, port 9100). In the web preview there is no printer: the text is returned to show.
import RawPrinter from "./rawPrinter";
import type { Data, Row } from "./db";
import { DEC, lineNet, money2 } from "./pos";
import { AR } from "@/lib/ar";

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
const len = (t: string) => Array.from(t.replace(/[\u200f\u2066-\u2069]/g, "")).length,   // the marks that set a direction take no room
  cut = (t: string, n: number) => Array.from(t).slice(0, Math.max(0, n)).join("");
const W = 32, ctr = (t: string) => { const c = cut(t, W); return " ".repeat(Math.floor((W - len(c)) / 2)) + c; },
  row = (a: string, b: string) => { const c = cut(a, W - len(b) - 1); return c + " ".repeat(Math.max(1, W - len(b) - len(c))) + b; };
// The print language (Brands → Settings → Receipt): Print Language for receipts, Kitchen Print Language for kitchen tickets, each Main, Localized
// or Main & Localized (each line in the main language, then in the localized one under it); Main and Localized Language say which is which.
// A line in Arabic starts with RLM: it is printed right to left (its text on the right, its amount on the left) and shown so in the preview.
type PL = "en" | "ar";
const RLM = "‏";
const langs = (a: any, k: "printLang" | "kitchenLang"): PL[] => { const m: PL = a.mainLang === "ar" ? "ar" : "en", l: PL = a.locLang === "en" ? "en" : "ar", v = a[k] || "main";
  return v === "localized" ? [l] : v === "both" && m !== l ? [m, l] : [m]; };
// a label in a language: its "(receipt)" form when the dictionary has one (a word that means something else on screen), else the plain key
// (in Arabic a filled-in part without Arabic letters, a number or an English name, is kept left to right: "-5.00" stays "-5.00")
const AL = /[\u0600-\u06ff]/, T = (lg: PL, s: string, v?: Record<string, string | number>) => { let r = lg === "ar" ? AR[s + " (receipt)"] ?? AR[s] ?? s : s;
  if (v) for (const k in v) { const x = String(v[k]); r = r.split("{" + k + "}").join(lg === "ar" && x && !AL.test(x) ? "\u2066" + x + "\u2069" : x); } return r; };
// a name in a language: the Arabic name when it has one, else the main name
const N = (lg: PL, r: any, name: string) => (lg === "ar" && String(r?.nameAr || "").trim()) || name;
const when = (t: string, lg: PL = "en") => { const d = new Date(t), z = (n: number) => String(n).padStart(2, "0");
  return `${z(d.getDate())}-${z(d.getMonth() + 1)}-${d.getFullYear()} ${d.toLocaleTimeString(lg === "ar" ? "ar-u-nu-latn" : "en-US", { hour: "numeric", minute: "2-digit" })}`; };
const inv = (n: any) => (n ? String(n).padStart(6, "0") : "");
// the ticket's lines: each one in every print language (a line the same in both is printed once); an amount goes on the first one only
function sheet(ls: PL[]) {
  const L: string[] = [];
  const put = (lg: PL, t: string, o: { amt?: string; c?: boolean; pad?: string } = {}) => {
    if (lg === "en") return L.push(o.c ? ctr(t) : o.amt != null ? row(t, o.amt) : cut((o.pad || "") + t, W));
    const b = (o.pad || "") + t;   // Arabic: not cut (the picture squeezes a long line); 2+ spaces before the amount, so it goes to the other edge
    L.push(RLM + (o.c ? ctr(t) : o.amt != null ? b + " ".repeat(Math.max(2, W - len(b) - len(o.amt))) + o.amt : b));
  };
  const say = (mk: (lg: PL) => string | null | undefined, o: { amt?: string; c?: boolean; pad?: string } = {}) => { let first: string | null = null;
    ls.forEach((lg, k) => { const t = mk(lg); if (t == null || t === "" && o.amt == null) return; if (k && t === first) return; put(lg, t, k && first != null ? { ...o, amt: undefined } : o); if (first == null) first = t; }); };
  return { L, put, say, raw: (t: string) => L.push(t) };
}
const typOf = (lg: PL, o: Row, up?: boolean) => { const t = o.type === "dinein" ? T(lg, "In Store") + (o.table ? " " + T(lg, "T{n}", { n: o.table }) : "") : T(lg, o.type === "pickup" || o.type === "takeaway" ? "Pickup" : "Delivery");
  return up && lg === "en" ? t.toUpperCase() : t; };
// a modifier option's name in a language (a combo pick: its item's name, what follows it kept)
const optName = (S: Data, lg: PL, x: any) => { const id = String(x.id || "");
  if (!id.startsWith("cmb:")) return N(lg, S.modifier_options.find(z => z.id === x.id), x.name);
  const q = S.products.find(z => z.id === x.productId); return q && String(x.name).startsWith(q.name) ? N(lg, q, q.name) + String(x.name).slice(q.name.length) : x.name; };
const modsIn = (S: Data | undefined, lg: PL, i: any, hideFree?: boolean): string[] => {
  if (!S || lg === "en" || !Array.isArray(i.options) || !i.options.length) return modLines(i, hideFree).map(m => (m.startsWith("Note: ") && lg === "ar" ? T(lg, "Note: {x}", { x: m.slice(6) }) : m));
  return modLines({ ...i, note: undefined, options: i.options.map((x: any) => ({ ...x, name: optName(S, lg, x) })) }, hideFree).concat(i.note ? [T(lg, "Note: {x}", { x: i.note })] : []); };

export function receiptText(S: Data, branch: Row | null, o: Row) {
  const a = appSet(S, branch?.brandId), dec = DEC(S), co: any = S.settings.find(x => x.id === "company") || {}, sym = String(co.currencySymbol || co.currency || "USD").trim();
  const ls = langs(a, "printLang"), { L, put, say, raw } = sheet(ls), br = S.brands.find(b => b.id === branch?.brandId), net = (+o.total || 0) - (+o.tax || 0);
  say(lg => (lg === "en" ? (br?.name || "skwyd hub").toUpperCase() : N(lg, br, br?.name || "skwyd hub")), { c: true }); say(lg => N(lg, branch, branch?.name || ""), { c: true });
  String(a.receiptHeader || branch?.settings?.receiptHeader || "").split("\n").map(l => l.trim()).filter(Boolean).forEach(l => say(() => l, { c: true }));   // the store's own words, as typed
  const tax = branch?.taxNumber || co.taxNumber; if (tax) say(lg => T(lg, "VAT No. {x}", { x: tax }), { c: true }); if (branch?.phone) say(lg => T(lg, "Tel {x}", { x: branch.phone }), { c: true });
  raw("");
  if (a.invoiceTitle && o.status !== "refund") { say(() => a.invoiceTitle, { c: true }); raw(""); }
  if (o.status === "refund") say(lg => T(lg, "*** REFUND ***"), { c: true });
  ls.forEach((lg, k) => { const ty = typOf(lg, o);   // the order number on the one edge, its type on the other
    if (a.showOrderNo !== false) put(lg, T(lg, "Order {n}", { n: o.no || "—" }), { amt: ty }); else if (!k || ty !== typOf(ls[0], o)) put(lg, ty); });
  if (o.ref) say(lg => T(lg, "Ref {x}", { x: o.ref })); if (a.rcptInvoice && o.invoiceNo) say(lg => T(lg, "Check {x}", { x: inv(o.invoiceNo) }));
  if (o.status === "refund" && o.invoiceRef) say(lg => T(lg, "Refund of check {x}", { x: inv(o.invoiceRef) }));
  if (a.rcptSource && o.source) say(lg => T(lg, "Source: {x}", { x: o.source })); if (o.type === "dinein" && +o.guests) say(lg => T(lg, "Guests: {n}", { n: o.guests }));
  if (a.rcptCustomer && (o.customerName || o.phone)) say(() => [o.customerName, o.type === "pickup" && a.phoneOnPickup === false ? "" : o.phone].filter(Boolean).join(" · "));
  say(lg => when(o.createdAt, lg)); raw("-".repeat(W));
  (o.items || []).forEach((i: any) => { if (i.voided) return; const p = S.products.find(x => x.id === i.productId);
    ls.forEach((lg, k) => { const n = N(lg, p, i.name); if (k && n === N(ls[0], p, i.name)) return;   // the name in each language, the amount on the first
      if (!k) put(lg, T(lg, "{q} x {name}", { q: i.qty, name: n }), { amt: lineNet(i).toFixed(dec) }); else put(lg, n, { pad: "     " }); });
    const ms = ls.map(lg => modsIn(S, lg, i, a.hideFreeMods)); ms[0].forEach((_, j) => say(lg => ms[ls.indexOf(lg)][j], { pad: "   - " }));
    if (+i.disc) say(lg => T(lg, "discount {x}", { x: "-" + (+i.disc).toFixed(dec) }), { pad: "  " }); });
  raw("-".repeat(W));
  if (+o.discount) say(lg => (o.promo?.name ? cut(String(o.promo.name), 22) : o.discountType === "amt" ? T(lg, "Discount") : T(lg, "Discount {n}%", { n: o.discountPct })), { amt: "-" + (+o.discount).toFixed(dec) });
  (o.charges || []).filter((c: any) => +c.amount).forEach((c: any) => say(lg => N(lg, S.charges.find(x => x.id === c.id) || c, c.name), { amt: (+c.amount).toFixed(dec) }));
  // Subtotal + Delivery + Tax + Rounding = TOTAL
  const fee = +o.deliveryFee || 0, rnd = +(o.payment?.rounding ?? o.rounding) || 0;
  if (a.showSubtotal !== false) say(lg => T(lg, "Subtotal"), { amt: (net - fee - rnd).toFixed(dec) });
  if (fee) say(lg => T(lg, "Delivery fee"), { amt: fee.toFixed(dec) });
  if (a.rcptTax) say(lg => T(lg, "Tax"), { amt: (+o.tax || 0).toFixed(dec) });
  if (rnd) say(lg => T(lg, "Rounding"), { amt: rnd.toFixed(dec) });
  say(lg => T(lg, "TOTAL {x}", { x: sym }), { amt: (+o.total || 0).toFixed(dec) });
  const t2 = money2(S, +o.total || 0); if (t2) say(() => "=", { amt: t2 });
  if (o.payment) { const p = o.payment, pm = S.payment_methods.find(x => x.id === p.methodId), mn = (lg: PL) => N(lg, pm, lg === "ar" ? AR[p.method] ?? p.method : p.method);
    say(lg => T(lg, o.status === "refund" ? "Refunded ({x})" : "Paid ({x})", { x: mn(lg) }), { amt: Math.abs(+p.tendered || 0).toFixed(dec) }); if (+p.change) say(lg => T(lg, "Change"), { amt: (+p.change).toFixed(dec) }); }
  if (o.receiptNotes) { raw(""); String(o.receiptNotes).split("\n").map(l => l.trim()).filter(Boolean).forEach(l => say(() => l)); }
  raw(""); const foot = String(a.receiptFooter || branch?.settings?.receiptFooter || "");
  if (foot) foot.split("\n").map(l => l.trim()).filter(Boolean).forEach(l => say(() => l, { c: true })); else say(lg => T(lg, "Thank you!"), { c: true });   // the default thanks in each print language
  return L.join("\n");
}
// kitchen ticket: big order number, type, time, then each item with its modifiers (no prices), in the Kitchen Print Language
export function kitchenText(o: Row, S?: Data, brandId?: string) {
  const a: any = S ? appSet(S, brandId) : {}, ls = S ? langs(a, "kitchenLang") : ["en" as PL], { L, put, say, raw } = sheet(ls);
  say(lg => T(lg, "KITCHEN"), { c: true }); say(lg => T(lg, "ORDER #{n}", { n: o.no || "—" }), { c: true }); say(lg => typOf(lg, o, true), { c: true });
  if (o.ref) say(() => o.ref, { c: true }); if (o.source && o.channel !== "pos") say(() => o.source, { c: true });
  say(lg => when(o.createdAt, lg)); raw("=".repeat(W));
  const rank = (i: any) => { const c = S?.categories.find(c => c.id === S.products.find(p => p.id === i.productId)?.categoryId); return c?.sort ?? 999; };
  const its = S && a.kitchenSort === "category" ? [...(o.items || [])].sort((a: any, b: any) => rank(a) - rank(b)) : (o.items || []);   // Brands → Settings: kitchen ticket by category
  its.forEach((i: any) => { const p = S?.products.find(x => x.id === i.productId);
    ls.forEach((lg, k) => { const n = N(lg, p, i.name); if (!k) put(lg, T(lg, "{q} x {name}", { q: i.qty, name: n })); else if (n !== N(ls[0], p, i.name)) put(lg, n, { pad: "     " }); });
    const ms = ls.map(lg => modsIn(S, lg, i)); ms[0].forEach((_, j) => say(lg => ms[ls.indexOf(lg)][j], { pad: "   - " })); });
  raw("=".repeat(W)); if (o.notes) say(lg => T(lg, "NOTE: {x}", { x: o.notes }));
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
  const rtl = line.startsWith(RLM); if (rtl) line = line.slice(1);   // an Arabic line: mirrored, its text from the right edge and its amount at the left
  const cw = DOTS / W, px = cw * 2, h = Math.ceil(px * 1.3) + 4;
  const cv = document.createElement("canvas"); cv.width = DOTS; cv.height = h;
  const c = cv.getContext("2d"); if (!c) return null;
  c.fillStyle = "#fff"; c.fillRect(0, 0, DOTS, h); c.fillStyle = "#000"; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.font = `${px}px sans-serif`;
  const dir = (t: string) => { c.direction = rtl && AL.test(t) ? "rtl" : "ltr"; };   // an amount or a number reads left to right, Arabic words right to left
  const y = Math.round(px + 2), body = line.trimEnd(), lead = body.length - body.trimStart().length;
  const put = (t: string, x: number, end: number, right?: boolean) => { dir(t); const w = c.measureText(t).width, k = w > end - x && w > 0 ? Math.max(0.6, (end - x) / w) : 1;
    c.save(); c.beginPath(); c.rect(x, 0, end - x, h); c.clip(); c.translate(right ? Math.max(x, end - w * k) : x, 0); c.scale(k, 1); c.fillText(t, 0, y); c.restore(); };
  const m = body.match(rtl ? /^(.*?\S)\s{2,}(\S.*)$/ : /^(.*\S)\s{2,}(\S+)$/);
  if (m) { dir(m[2]); const rw = c.measureText(m[2]).width; c.fillText(m[2], rtl ? 0 : DOTS - rw, y);
    if (rtl) put(m[1].trimStart(), rw + cw, DOTS - lead * cw, true); else put(m[1].trimStart(), lead * cw, DOTS - rw - cw); }
  else { const t = body.trim(), centred = lead > 0 && Math.abs(lead - Math.floor((W - len(t)) / 2)) <= 1;
    if (rtl && !centred) put(t, 0, DOTS - lead * cw, true);
    else { dir(t); put(t, Math.min(centred ? Math.max(0, (DOTS - c.measureText(t).width) / 2) : lead * cw, DOTS - cw), DOTS); } }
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
