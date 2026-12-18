// Import and export, as Foodics does it:
// - Export gives the rows you see (search and filters applied) in the same columns as the import template, so an
//   exported file can be changed and imported back.
// - Import starts from that template. Every row is checked first; if any row has a problem nothing is saved and each
//   problem is listed with its row number. Rows whose key (SKU, reference…) matches a record update it, the rest are
//   added. A blank cell keeps the current value. Import never deletes; a key that matches a deleted record is an error.
import type { Row } from "@/lib/db";
import type { Field } from "./EditDrawer";

export type IO = {
  col: string;
  fields: Field[];
  /** every record of the collection (deleted ones too), to match keys against */
  all: Row[] | null;
  /** the field that identifies a record in the file (e.g. sku); matched without case */
  key: string;
  idPrefix?: string;
  /** saved with new records only */
  defaults?: Record<string, any>;
  /** returns a problem with a row's final values */
  check?: (data: Record<string, any>, id: string | null) => string | undefined;
  /** export only (no import), e.g. records with parts a file can't hold */
  exportOnly?: boolean;
  name: string;
};

export const MAX_ROWS = 1000;
const SEP = " | ";
const cols = (io: IO) => io.fields.filter(f => f.t !== "image");
const low = (s: unknown) => (typeof s === "string" || typeof s === "number" ? String(s) : "").trim().toLowerCase();

const cell = (f: Field, v: any): string => {
  if (v == null || v === "") return "";
  if (f.t === "switch") return v ? "Yes" : "No";
  if (f.t === "select") return f.opts?.find(o => o[0] === v)?.[1] ?? String(v);
  if (f.t === "multi") return (Array.isArray(v) ? v : []).map((x: string) => f.opts?.find(o => o[0] === x)?.[1] ?? x).join(SEP);
  if (f.t === "list") return (Array.isArray(v) ? v : []).join(SEP);
  return String(v);
};

const esc = (s: string) => /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
export const toCsv = (rows: string[][]) => "\ufeff" + rows.map(r => r.map(esc).join(",")).join("\r\n");

const fileName = (io: IO, end: string) => io.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + end;
const save = (name: string, data: BlobPart, type: string) => {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** an Excel file: one sheet with bold column names (the Excel library loads only when it's needed) */
async function saveXlsx(name: string, sheet: string, rows: (string | number)[][], numCols: Set<number>) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(sheet.slice(0, 31) || "Sheet1");
  rows.forEach((r, i) => ws.addRow(i === 0 ? r : r.map((v, c) => typeof v === "string" && numCols.has(c) && v !== "" && isFinite(+v) ? +v : v)));
  ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.columns.forEach((c, i) => { c.width = Math.min(40, Math.max(10, ...rows.map(r => String(r[i] ?? "").length + 2))); });
  save(name + ".xlsx", await wb.xlsx.writeBuffer(), XLSX);
}
const nums = (io: IO) => new Set(cols(io).map((f, i) => f.t === "number" ? i : -1).filter(i => i >= 0));

/** any table as an Excel file (lists without an import template) */
export const exportTable = (name: string, rows: (string | number)[][]) => saveXlsx(name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + stamp(), name, rows, new Set());

/** a report or document list as an Excel file: numbers stay numbers, anything else becomes text */
export const xl = (name: string, rows: unknown[][]) => { void exportTable(name.replace(/\.csv$/i, ""), rows.map(r => r.map(v => typeof v === "number" ? v : v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v as string | boolean)))); };

export async function exportRows(io: IO, rows: Row[]) {
  const fs = cols(io);
  await saveXlsx(fileName(io, stamp()), io.name, [fs.map(f => f.l), ...rows.map(r => fs.map(f => (!f.showIf || f.showIf(r)) ? cell(f, r[f.k]) : ""))], nums(io));
}
export const template = (io: IO) => saveXlsx(fileName(io, "template"), io.name, [cols(io).map(f => f.l)], nums(io));

/** the first sheet of an Excel file, or a CSV file, as rows of text */
export async function readFile(f: File): Promise<string[][]> {
  if (/\.csv$|\.txt$/i.test(f.name)) return parseCsv(await f.text());
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
  const ws = wb.worksheets[0]; if (!ws) return [];
  const out: string[][] = [];
  ws.eachRow({ includeEmpty: false }, row => {
    const vals: string[] = [];
    for (let c = 1; c <= ws.columnCount; c++) { const v = row.getCell(c).value as any;
      vals.push(v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "object" ? String(v.result ?? v.text ?? (v.richText ? v.richText.map((t: any) => t.text).join("") : "")) : String(v)); }
    out.push(vals);
  });
  return out.filter(r => r.some(x => x.trim() !== ""));
}
const stamp = () => new Date().toISOString().slice(0, 10);

export function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = [], c = "", q = false;
  const s = text.replace(/^\ufeff/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === "," || ch === ";" && !s.includes(",")) { row.push(c); c = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && s[i + 1] === "\n") i++; row.push(c); out.push(row); row = []; c = ""; }
    else c += ch;
  }
  if (c !== "" || row.length) { row.push(c); out.push(row); }
  return out.filter(r => r.some(x => x.trim() !== ""));
}

export type Plan = { adds: { id: string; data: Record<string, any> }[]; updates: { id: string; data: Record<string, any> }[]; errors: string[] };

/** reads the file's rows into records to add and update, or the problems that stop the import */
export function plan(io: IO, grid: string[][], makeId: () => string): Plan {
  const errors: string[] = [], adds: Plan["adds"] = [], updates: Plan["updates"] = [];
  if (!grid.length) return { adds, updates, errors: ["The file is empty. Start from the template."] };
  const fs = cols(io), head = grid[0].map(low), at = new Map(fs.map(f => [f.k, head.indexOf(low(f.l))]));
  const unknown = grid[0].filter(h => h.trim() && !fs.some(f => low(f.l) === low(h)));
  if (unknown.length) errors.push(`Unknown column${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}. Use the template's column names.`);
  const keyF = fs.find(f => f.k === io.key)!;
  if ((at.get(io.key) ?? -1) < 0) errors.push(`The "${keyF.l}" column is missing. It tells which records to update.`);
  const body = grid.slice(1);
  if (!body.length) errors.push("The file has no rows under the column names.");
  if (body.length > MAX_ROWS) errors.push(`Up to ${MAX_ROWS} rows at a time. This file has ${body.length}.`);
  if (errors.length) return { adds, updates, errors };
  const byKey = new Map<string, Row>(); (io.all || []).forEach(r => { const k = low(r[io.key]); if (k && (!byKey.has(k) || byKey.get(k)!.deleted)) byKey.set(k, r); });
  const seen = new Map<string, number>();
  body.forEach((line, i) => {
    const n = i + 2, val = (f: Field) => (at.get(f.k)! >= 0 ? line[at.get(f.k)!] ?? "" : "").trim();
    const key = val(keyF), old = key ? byKey.get(low(key)) : undefined, mine: string[] = [];
    if (key) { if (seen.has(low(key))) mine.push(`${keyF.l} "${key}" is also on row ${seen.get(low(key))}`); else seen.set(low(key), n); }
    if (old?.deleted) mine.push(`${keyF.l} "${key}" belongs to a deleted record. Restore it first`);
    const data: Record<string, any> = {};
    for (const f of fs) {
      if (at.get(f.k)! < 0) continue;
      const s = val(f); if (s === "") continue;
      if (f.t === "number") { const x = Number(s.replace(/,/g, "")); if (!isFinite(x) || x < 0) mine.push(`${f.l} "${s}" isn't a number`); else data[f.k] = x; }
      else if (f.t === "switch") { const b = ["yes", "true", "1", "on"].includes(low(s)) ? true : ["no", "false", "0", "off"].includes(low(s)) ? false : null; if (b == null) mine.push(`${f.l} must be Yes or No`); else data[f.k] = b; }
      else if (f.t === "select") { const o = f.opts?.find(o => low(o[1]) === low(s) || low(o[0]) === low(s)); if (!o) mine.push(`${f.l} "${s}" doesn't exist`); else data[f.k] = o[0]; }
      else if (f.t === "multi") { const ids: string[] = []; s.split("|").map(x => x.trim()).filter(Boolean).forEach(x => { const o = f.opts?.find(o => low(o[1]) === low(x) || low(o[0]) === low(x)); if (!o) mine.push(`${f.l} "${x}" doesn't exist`); else ids.push(o[0]); }); data[f.k] = [...new Set(ids)]; }
      else if (f.t === "list") data[f.k] = [...new Set(s.split("|").map(x => x.trim()).filter(Boolean))];
      else data[f.k] = s;
    }
    // unchanged values are left out, so re-importing an export changes nothing
    if (old) for (const k of Object.keys(data)) if (JSON.stringify(data[k]) === JSON.stringify(old[k] ?? (typeof data[k] === "boolean" ? false : undefined))) delete data[k];
    const final = { ...(old ? old : io.defaults || {}), ...data };
    // a field the record doesn't use (e.g. price on open pricing) is left out
    for (const f of fs) if (f.showIf && !f.showIf(final) && f.k in data) delete data[f.k];
    if (!old) for (const f of fs) if (f.req && (!f.showIf || f.showIf(final)) && (final[f.k] == null || final[f.k] === "" || (Array.isArray(final[f.k]) && !final[f.k].length))) mine.push(`${f.l} is required for a new record`);
    if (!mine.length && io.check) { const m = io.check(final, old?.id || null); if (m) mine.push(m); }
    if (mine.length) errors.push(`Row ${n}: ${mine.join("; ")}.`);
    else if (old) { if (Object.keys(data).length) updates.push({ id: old.id, data }); }
    else adds.push({ id: makeId(), data: { ...io.defaults, ...data, deleted: false } });
  });
  return errors.length ? { adds: [], updates: [], errors } : { adds, updates, errors };
}
