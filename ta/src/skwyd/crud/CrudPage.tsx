import { RiAddLine, RiArrowDownSLine, RiCheckLine, RiCloseLine, RiSortDesc, RiUploadCloud2Line } from "@remixicon/react";
import { cx } from "@/components/tremor/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { Label } from "@/components/tremor/Label";
import { Card } from "@/components/tremor/Card";
import { Callout } from "@/components/tremor/Callout";
import { refClean, REF_MAX } from "@/lib/ref";
import { FilterSelect, inSel, selList, useListSearch } from "@/components/tremor/data-table/FilterSelect";
import { Toggle } from "@/components/tremor/Toggle";
import { SelectNative } from "@/components/tremor/SelectNative";
// A Skwyd list page in the Tremor template style: title, data table (tabs, search, filters, export, view options, row menu, bulk actions), and a dialog to add or edit.
// Driven by the same kind of config as the current portal (CRUD in index.html): tabs, columns, fields, unique name, prep.
import { Suspense } from "react";
import { inPlace, money, openWin, sym } from "@/lib/util";
import { createPortal } from "react-dom";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageActions } from "@/components/shared/page-title";
import { Button } from "@/components/tremor/Button";
import { Badge } from "@/components/tremor/Badge";
import { Input } from "@/components/tremor/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/tremor/Select";
import { Switch } from "@/components/tremor/Switch";
import { Textarea } from "@/components/tremor/Textarea";
import { put, softDelete, newId, type Row } from "@/lib/db";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { FxPick } from "@/components/tremor/FxPick";
import { useSearchParams } from "react-router";
import { ImageField } from "../ui/ImageField";
import { ColorField } from "../ui/ColorField";
import { DateInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { askYes } from "../ui/confirm-lib";
import { DataTable, type DTColumn } from "@/components/tremor/data-table/DataTable";
import { downloadCsv, sortValue, textOf } from "@/components/tremor/data-table/textOf";
import { SegTabs } from "../ui/SegTabs";
import { ReorderDialog } from "../ui/ReorderDialog";
import { toast } from "../ui/toast-lib";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/tremor/Popover";
import { Checkbox } from "@/components/tremor/Checkbox";
import { FiltersButton, ListFilters, type FDef, type FVals } from "../ui/ListFilters";
import { applyF } from "../ui/filters-lib";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/tremor/Dropdown";
import { FlagPick } from "@/lib/flags";
import { isoOfDial, splitDial } from "@/lib/flags-lib";
import { phoneCheck } from "@/lib/phone";
import { live, parseCsv, useS } from "./crud-lib";
import { BulkEditDialog } from "./BulkEdit";
import { ArNamesButton, type ArKind } from "./ArNames";

// a Reference or SKU field: letters, numbers, dashes and underscores only (max 20)
const isRef = (f: { k: string; l: string; t?: string }) => !f.t && (/^(Reference|SKU)$/.test(f.l) || ["reference", "sku"].includes(f.k));
type Opt = [string, string];
export type S = Record<string, Row[]>;
type CField = {
  k: string; l: string; t?: "text" | "number" | "select" | "textarea" | "chk" | "multi" | "items" | "image" | "color" | "head" | "date" | "phone" | "pin";
  req?: boolean; ph?: string; note?: string; full?: boolean; lockEdit?: boolean; def?: any; drop?: boolean;
  cur?: boolean;   // an amount: the label shows the business currency, e.g. "Price (USD)"
  opts?: (s: S) => Opt[]; auto?: (s: S) => any; when?: { k: string; is: any }; whenNot?: { k: string; is: any }; hideIf?: (r: Row | null, s: S) => boolean;
};
type CCol = { h: string; cell: (r: Row, s: S) => ReactNode; num?: boolean };
/** Import / Export: each set is one CSV layout (e.g. items, items ingredients); import builds a plan of rows to add or change */
export type IoOp = { name: string; col: string; id?: string; newId?: string; data: Record<string, any> };
export type IoSet = { name: string; head: string[]; exp: (s: S) => unknown[][]; imp: (recs: Record<string, string>[], s: S) => { ops: IoOp[]; errs: string[] };
  before?: (d: Record<string, any>, cache: Record<string, string>) => Promise<void>; after?: () => Promise<void>;
  beforeCol?: string };   // where `before` adds rows (their ids are the cache's values), so a failed import can take them out again
export type CrudCfg = {
  io?: IoSet[];   // Import / Export menu
  kids?: (r: Row, s: S) => Row[];   // rows shown under a row (an item's variants): hidden from the list, opened with the arrow
  col: string; title: string; one: string; needs?: string[]; addLbl?: string;
  tabs: [string, string, (r: Row) => boolean][];
  sort?: (a: Row, b: Row) => number; search?: (r: Row, s: S) => string;
  cols: CCol[]; fields: CField[]; unique?: string; note?: string; sortable?: boolean; noSearch?: boolean;
  prep?: (data: Record<string, any>, id: string | null, s: S) => Promise<string | void> | string | void;
  canDelete?: (r: Row, s: S) => string;
  arNames?: ArKind;   // an Arabic Names button: fill in the Arabic names of the whole catalog at once
  bulkEdit?: boolean;   // the list's bulk bar has Edit: price, category, tax group, active for many rows at once
  delNote?: (r: Row, s: S) => string;   // a warning added to "Delete …?" (e.g. what else changes)
  filters?: (s: S) => FDef<Row>[];   // a Filters button with a side panel
  detail?: string;   // open rows on their own page (path?id=)
  emptyNote?: string;
  tile?: (r: Row, s: S) => { sub?: ReactNode; badge?: ReactNode };   // back office: the list as Foodics tiles (name, a line under it, a status on the right)   // back office: the Foodics note an empty list shows (what this list is for)
  boEdit?: boolean;   // back office: a row click opens the edit window, as in Foodics (the page stays under the row menu's Open)
  form?: (p: { s: S; row: Row | null; onClose: () => void }) => ReactNode;   // a page of its own form instead of the generic one
  urlFilter?: [string, string];
  scope?: { brand?: (r: Row, s: S) => string[]; store?: (r: Row, s: S) => string[] };   // Brand / Store filter buttons (an empty list = all brands / stores)
  saved?: (old: Row | null, data: Record<string, any>) => Promise<void> | void;   // after saving (e.g. update the employee app login)   // e.g. ["cat", "categoryId"]: /products?cat=… shows one category
};

const PER = 20;


// section: drawn as a part of a bigger page (its own heading and Create button, no page title); tabOverride: that page's tab
export default function CrudPage({ cfg, section, tabOverride }: { cfg: CrudCfg; section?: boolean; tabOverride?: string }) {
  const s = useS([cfg.col, ...(cfg.needs || []), ...(cfg.scope ? ["brands", "branches"] : [])]);
  const [fb, setFb] = useState(""), [fs, setFs] = useState("");
  const [tab0, setTab] = useState(cfg.tabs[0][0]), tab = tabOverride ?? tab0;
  const [edit, setEdit] = useState<Row | null | undefined>(undefined);   // undefined = closed, null = new
  const [bulk, setBulk] = useState<Row[] | null>(null);
  const [sorting, setSorting] = useState(false);
  const [F, setF] = useState<FVals>({}), [fOpen, setFOpen] = useState(false), [imp, setImp] = useState<IoSet | null>(null), [openK, setOpenK] = useState<Set<string>>(new Set());
  const [sp, setSp] = useSearchParams();
  const uf = cfg.urlFilter && sp.get(cfg.urlFilter[0]);

  const list = useMemo(() => {
    if (!s) return [];
    const f = cfg.tabs.find(t => t[0] === tab)?.[2] || live;
    const hit = (sel: string, l: string[]) => !sel || !l.length || l.some(x => inSel(sel, x));
    const brandsOf = (r: Row) => cfg.scope?.brand ? cfg.scope.brand(r, s).filter(Boolean) : (cfg.scope?.store?.(r, s) || []).map(id => s.branches.find(b => b.id === id)?.brandId).filter(Boolean);
    return applyF(s[cfg.col], cfg.filters ? cfg.filters(s) : [], F).filter(f).filter(r => !uf || r[cfg.urlFilter![1]] === uf)
      .filter(r => !cfg.scope || (hit(fb, brandsOf(r)) && (!cfg.scope.store || hit(fs, cfg.scope.store(r, s).filter(Boolean)))))
      .sort(cfg.sort || ((a, b) => String(a.name || "").localeCompare(String(b.name || ""))));
  }, [s, tab, cfg, uf, fb, fs, F]);
  // variants: hide them from the list and show them under their item when it is opened (the arrow)
  const kidIds = useMemo(() => !s || !cfg.kids ? new Set<string>() : new Set(s[cfg.col].filter(live).flatMap(r => cfg.kids!(r, s).map(k => k.id))), [s, cfg]);
  const rows = useMemo(() => !s || !cfg.kids ? list : list.filter(r => !kidIds.has(r.id)).flatMap(r => openK.has(r.id) ? [r, ...cfg.kids!(r, s).map(k => ({ ...k, __kid: true }))] : [r]), [s, cfg, list, kidIds, openK]);
  const page = (r: Row) => openWin(cfg.detail + "?id=" + r.id), winFirst = !cfg.detail || (cfg.boEdit && isBo());
  const open = (r: Row) => winFirst ? setEdit(r) : page(r);
  const del = async (rows: Row[], on: boolean) => {
    if (!s) return;
    if (on) { const why = rows.map(r => cfg.canDelete?.(r, s) || "").find(Boolean); if (why) return toast(why, "error");
      const note = rows.map(r => cfg.delNote?.(r, s) || "").filter(Boolean).join("\n\n");
      if (!(await askYes((rows.length === 1 ? `Delete ${rows[0].name || "this " + cfg.one.toLowerCase()}?` : `Delete ${rows.length} ${cfg.title.toLowerCase()}?`) + (note ? "\n\n" + note : ""), "Delete", true))) return; }
    try { for (const r of rows) await softDelete(cfg.col, r.id, on); toast(on ? `${rows.length === 1 ? cfg.one : rows.length + " " + cfg.title.toLowerCase()} deleted` : `${rows.length === 1 ? cfg.one : rows.length + " " + cfg.title.toLowerCase()} restored`, on ? "error" : "success"); }
    catch (e: any) { toast(e?.message || "Couldn't save.", "error"); } };
  const deletedTab = /deleted/i.test(cfg.tabs.find(t => t[0] === tab)?.[1] || "");
  const columns = useMemo<DTColumn<Row>[]>(() => !s ? [] : cfg.cols.map((c, i) => ({ id: c.h || "col" + i, title: c.h, num: c.num, value: r => sortValue(c.cell(r, s)),
    cell: r => { if (i || !cfg.kids) return c.cell(r, s); const n = r.__kid ? 0 : cfg.kids(r, s).length, on = openK.has(r.id);
      return <span className="flex items-center gap-1">{n ? <Button type="button" variant="ghost" aria-label={(on ? "Hide" : "Show") + " variants of " + r.name} aria-expanded={on}
        onClick={e => { e.stopPropagation(); setOpenK(x => { const y = new Set(x); if (on) y.delete(r.id); else y.add(r.id); return y; }); }}
        className="flex size-7 shrink-0 items-center justify-center rounded-md border-0 p-0 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"><RiArrowDownSLine className={cx("size-5 transition-transform", !on && "-rotate-90")} aria-hidden="true" /></Button>
        : <span className={cx("shrink-0", r.__kid ? "w-12 ps-4 text-gray-500 dark:text-gray-400" : "w-7")} aria-hidden="true">{r.__kid ? "↳" : ""}</span>}{c.cell(r, s)}</span>; } })), [s, cfg, openK]);

  // Tremor dashboard template "Details" page: title, then the data table (filter bar, sortable columns, row menu, pagination)
  return (
    <>
      {section ? <div className="mb-6 flex items-center justify-between gap-4"><h2 className="text-xl text-gray-900 dark:text-gray-50">{cfg.title}</h2>
        {s && <Button type="button" onClick={() => setEdit(null)}>{cfg.addLbl || "Create " + cfg.one}</Button>}</div> : <PageBreadcrumb pageTitle={cfg.title} />}
      {/* Foodics: the page's main buttons sit beside its title (Import / Export, Sort, then the purple Add) */}
      {s && !section && <PageActions>{cfg.scope && <FilterSelect multiple title="Brand" value={fb} onChange={v => { setFb(v); setFs(x => selList(x).filter(id => inSel(v, s.branches.find(b => b.id === id)?.brandId)).join(",")); }} options={s.brands.filter(live).map(b => ({ value: String(b.id), label: String(b.name) }))} />}
            {cfg.scope?.store && <FilterSelect multiple title="Store" value={fs} onChange={setFs} options={s.branches.filter(b => live(b) && b.active !== false && inSel(fb, b.brandId)).map(b => ({ value: String(b.id), label: String(b.name) }))} />}{cfg.arNames && <ArNamesButton kind={cfg.arNames} />}{cfg.io && <IoMenu sets={cfg.io} s={s} title={cfg.title} onImport={setImp} />}{cfg.sortable && <Button type="button" variant="secondary" className="gap-2" onClick={() => setSorting(true)}>{isBo() ? <><RiSortDesc className="size-5" aria-hidden="true" />Sort {cfg.title}</> : "Sort"}</Button>}<Button type="button" onClick={() => setEdit(null)} className="gap-2"><RiAddLine className="size-5" />{cfg.addLbl || "Create " + cfg.one}</Button></PageActions>}
      {uf && <Callout className="mb-4" title={`Filtered to one ${cfg.urlFilter![0] === "mod" ? "modifier" : "category"}`}><Button type="button" variant="secondary" onClick={() => { sp.delete(cfg.urlFilter![0]); setSp(sp); }}>Show all</Button></Callout>}
      {cfg.note && <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{cfg.note}</p>}
      {/* Foodics settings lists (taxes, payment methods, charges): tiles; a tile opens the edit window */}
      {s && isBo() && cfg.tile ? <>
        {!section && cfg.tabs.length > 1 && <div className="mb-6"><SegTabs value={tab} onChange={v => setTab(v)} items={cfg.tabs.map(t => [t[0], t[1]])} /></div>}
        {!rows.length ? <p className="py-6 text-base text-gray-900 dark:text-gray-50">{cfg.emptyNote || `No ${cfg.title.toLowerCase()} yet.`}</p>
          : <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-7 sm:grid-cols-[repeat(auto-fill,220px)]">{rows.map(r => { const t = cfg.tile!(r as Row, s);
            return <button key={r.id} type="button" onClick={() => deletedTab ? void del([r as Row], false) : open(r as Row)} title={deletedTab ? "Restore" : undefined}
              className="flex min-h-[84px] flex-col justify-center gap-1 rounded-lg bg-white px-5 py-4 text-start shadow-(--shadow-fx) hover:bg-gray-50 dark:border dark:border-gray-800 dark:bg-gray-950 dark:hover:bg-gray-900">
              <span className="text-[15px] font-semibold text-gray-900 dark:text-gray-50">{String((r as Row).name || "—")}</span>
              {(t.sub != null || t.badge) && <span className="flex items-center justify-between gap-2 text-sm text-gray-900 dark:text-gray-50"><span className="min-w-0 truncate">{t.sub}</span>{t.badge}</span>}
            </button>; })}</div>}
      </> : !s ? <div className="p-10 text-center text-sm text-gray-500 dark:text-gray-400">Loading…</div> : (
        <DataTable<Row>
          key={tab}
          data={rows}
          columns={columns}
          getRowId={r => r.id}
          searchText={r => cfg.search ? cfg.search(r, s) : String(r.name || "")}
          searchPlaceholder={cfg.noSearch || cfg.filters ? false : undefined}
          toolbar={cfg.tabs.length > 1 ? <>{cfg.tabs.length > 1 && <SegTabs value={tab} onChange={v => setTab(v)} items={cfg.tabs.map(t => [t[0], t[1]])} />}
          </> : undefined}
          tools={cfg.filters ? <FiltersButton F={F} onClick={() => setFOpen(true)} onClear={() => setF({})} /> : undefined}
          onRowClick={open}
          rowActions={[
            ...(cfg.detail ? [{ label: "Open", onSelect: page }] : []), ...(winFirst ? [{ label: "Edit", onSelect: (r: Row) => setEdit(r) }] : []),
            ...(deletedTab ? [{ label: "Restore", onSelect: (r: Row) => del([r], false) }] : [{ label: "Delete", danger: true, onSelect: (r: Row) => del([r], true) }]),
          ]}
          bulk={deletedTab ? [{ label: "Restore", action: (rows: Row[]) => del(rows, false) }] : [...(cfg.bulkEdit ? [{ label: "Edit", action: (rows: Row[]) => setBulk(rows) }] : []), { label: "Delete", action: (rows: Row[]) => del(rows, true) }]}
          onExport={cfg.io ? undefined : rows => downloadCsv(cfg.title, cfg.cols.map(c => c.h), rows.map(r => cfg.cols.map(c => textOf(c.cell(r, s)))))}
          empty={<EmptyState text={isBo() && cfg.emptyNote ? cfg.emptyNote : tab === cfg.tabs[0][0] ? `No ${cfg.title.toLowerCase()} yet.` : "Nothing here."} />}
          pageSize={PER}
        />
      )}
      {imp && s && <ImportDialog set={imp} s={s} onClose={() => setImp(null)} />}
      {cfg.filters && s && <ListFilters open={fOpen} defs={cfg.filters(s)} F={F} onApply={f => { setF(f); setFOpen(false); }} onClose={() => setFOpen(false)} />}
      {sorting && s && <SortDialog cfg={cfg} rows={s[cfg.col].filter(cfg.tabs[0][2]).sort(cfg.sort || ((a, b) => String(a.name || "").localeCompare(String(b.name || ""))))} onClose={() => setSorting(false)} />}
      {bulk && s && <BulkEditDialog col={cfg.col} rows={bulk} s={s} onClose={() => setBulk(null)} />}
      {edit !== undefined && s && (cfg.form ? <Suspense fallback={null}>{cfg.form({ s, row: edit, onClose: () => setEdit(undefined) })}</Suspense> : <EditDialog cfg={cfg} s={s} row={edit} onClose={() => setEdit(undefined)} />)}
    </>
  );
}

/** Sort: put the rows in the order they show (e.g. the POS payment buttons). Save writes each row's sort number. */
function SortDialog({ cfg, rows, onClose }: { cfg: CrudCfg; rows: Row[]; onClose: () => void }) {
  return <ReorderDialog title={`Sort ${cfg.title}`} items={rows.map(r => ({ id: r.id, name: String(r.name ?? "") }))} onClose={onClose} onSave={async ids => {
    try { for (let i = 0; i < ids.length; i++) if (rows.find(r => r.id === ids[i])?.sort !== i) await put(cfg.col, ids[i], { sort: i }); toast("Order saved"); }
    catch (e: any) { toast(e?.message || "Couldn't save.", "error"); return false; } }} />;
}

// inline: the same form laid out as a page (an item's page): head draws the page title with Delete and Save; tabs sit under it;
// pane: a tab's page shown in the form's place (the form stays filled in underneath); after: more under the fields
type InlineEdit = { head: (btns: ReactNode) => ReactNode; tabs?: ReactNode; pane?: ReactNode; after?: ReactNode };
export function EditDialog({ cfg, s, row, onClose, inline }: { cfg: CrudCfg; s: S; row: Row | null; onClose: () => void; inline?: InlineEdit }) {
  const init = () => { const d: Record<string, any> = {};
    for (const f of cfg.fields) { if (f.t === "head") continue; d[f.k] = row ? (row[f.k] ?? f.def ?? (f.t === "chk" ? false : f.t === "multi" || f.t === "items" ? [] : "")) : f.auto ? f.auto(s) : f.def ?? (f.t === "chk" ? false : f.t === "multi" || f.t === "items" ? [] : ""); }
    return d; };
  const [d, setD] = useState<Record<string, any>>(init);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false), [more, setMore] = useState(false), [tried, setTried] = useState(false);   // the read-only record page (inline, back office): the Edit pop-up and Show More
  const set = (k: string, v: any) => setD(p => ({ ...p, [k]: v }));
  const vis = (f: CField) => !(f.hideIf && f.hideIf(row, s)) && (!f.when || d[f.when.k] === f.when.is) && (!f.whenNot || d[f.whenNot.k] !== f.whenNot.is);

  async function save() {
    setErr("");
    for (const f of cfg.fields) if (f.t === "phone" && vis(f) && d[f.k] && phoneCheck(d[f.k])) return setErr(`${f.l}: ${phoneCheck(d[f.k])}.`);   // the country's number of digits
    for (const f of cfg.fields) if (f.req && vis(f) && f.t !== "head" && (d[f.k] === "" || d[f.k] == null || (Array.isArray(d[f.k]) && !d[f.k].length))) return setErr(`${f.l} is required.`);
    // prices, costs, quantities, rates and minutes are never below 0
    for (const f of cfg.fields) if (f.t === "number" && vis(f) && d[f.k] !== "" && d[f.k] != null && +d[f.k] < 0) return setErr(`${f.l.replace(/ \(.*\)$/, "")} can't be below 0.`);
    if (cfg.unique && s[cfg.col].some(r => live(r) && r.id !== row?.id && String(r[cfg.unique!] || "").trim().toLowerCase() === String(d[cfg.unique!] || "").trim().toLowerCase())) return setErr(`Another ${cfg.one.toLowerCase()} has this name.`);
    const data: Record<string, any> = {};
    for (const f of cfg.fields) if (f.t !== "head" && (vis(f) || !row)) data[f.k] = f.t === "number" ? (d[f.k] === "" || d[f.k] == null ? null : +d[f.k]) : f.t === "date" ? (d[f.k] || null) : typeof d[f.k] === "string" ? d[f.k].trim() : d[f.k];
    setBusy(true);
    try {
      const msg = cfg.prep ? await cfg.prep(data, row?.id || null, s) : ""; if (msg) return setErr(msg);
      const id = row?.id || data.id || newId(cfg.col.slice(0, 3)); delete data.id;
      await put(cfg.col, id, row ? data : { ...data, deleted: false });
      try { await cfg.saved?.(row, { ...data, id }); } catch (e: any) { toast(e?.message || "Saved, but the login couldn't be updated.", "error"); }
      toast(row ? `${cfg.one} saved` : `${cfg.one} added`); if (!inline) onClose();
    } catch (e: any) { setErr(e?.message || "Couldn't save."); } finally { setBusy(false); }
  }
  async function del(on: boolean) {
    const why = on && cfg.canDelete ? cfg.canDelete(row!, s) : ""; if (why) return setErr(why);
    const note = on ? cfg.delNote?.(row!, s) || "" : "";
    if (on && !(await askYes(`Delete ${row?.name || "this " + cfg.one.toLowerCase()}?` + (note ? "\n\n" + note : ""), "Delete", true))) return;   // deleting always asks first
    setBusy(true); try { await softDelete(cfg.col, row!.id, on); toast(on ? `${cfg.one} deleted` : `${cfg.one} restored`, on ? "error" : "success"); onClose(); } catch (e: any) { setErr(e?.message || "Couldn't save."); } finally { setBusy(false); }
  }

  // Foodics record page (back office): the record opens read-only — its fields in a two-column card with Show More —
  // and "Edit …" opens the same form in a pop-up (Delete is in that pop-up); Deactivate / Activate when it has an Active switch
  if (inline && row && !inline.pane && inPlace()) {
    const shown = cfg.fields.filter(f => f.t !== "head" && vis(f) && f.t !== "pin" && f.t !== "image"), cut = more ? shown : shown.slice(0, 12);
    const hasActive = cfg.fields.some(f => f.k === "active" && f.t === "chk") || "active" in row;
    const pill = hasActive && !row.deleted ? <Badge variant={row.active === false ? "neutral" : "success"}>{row.active === false ? "Inactive" : "Active"}</Badge> : null;
    const toggle = async () => { setBusy(true); try { await put(cfg.col, row.id, { active: row.active === false }); toast(row.active === false ? `${cfg.one} activated` : `${cfg.one} deactivated`); } catch (e: any) { toast(e?.message || "Couldn't save.", "error"); } finally { setBusy(false); } };
    return <>
      {inline.head(<>{row.deleted
        ? <Button variant="secondary" type="button" disabled={busy} onClick={() => del(false)}>Restore</Button>
        : <>{hasActive && <Button variant="secondary" type="button" className="gap-2" disabled={busy} onClick={toggle}>{row.active === false ? <RiCheckLine className="size-5" /> : <RiCloseLine className="size-5" />}{row.active === false ? "Activate" : "Deactivate"} {cfg.one}</Button>}
          <Button type="button" className="bg-[#004fb5] hover:bg-[#003f91] border-[#004fb5] dark:bg-[#004fb5]" onClick={() => setEditing(true)}>Edit {cfg.one}</Button></>}</>)}
      {pill && <TitleBadge>{pill}</TitleBadge>}
      {inline.tabs}
      <Card className="mx-auto max-w-[1072px] in-[.bo]:mb-16 in-[.bo]:py-5">
        <dl className="grid grid-cols-1 gap-x-10 gap-y-4 in-[.bo]:gap-x-12 in-[.bo]:gap-y-5 sm:grid-cols-2">
          {cut.map(f => <div key={f.k} className={cx("min-w-0 border-b border-gray-300 pb-1 dark:border-gray-800", f.t === "textarea" && "sm:col-span-2")}>
            <dt className="text-[15px] leading-6 text-gray-500 in-[.bo]:mb-1 dark:text-gray-400">{f.l}{f.cur ? ` (${sym()})` : ""}</dt>
            <dd className="min-h-6 text-base break-words text-gray-900 dark:text-gray-50">{viewVal(f, row[f.k], s)}</dd></div>)}
        </dl>
        {shown.length > 12 && <div className="mt-5 flex justify-center"><Button type="button" variant="secondary" onClick={() => setMore(m => !m)}>{more ? "Show Less" : "Show More"}</Button></div>}
      </Card>
      {inline.after && <div className="in-[.bo]:mx-auto in-[.bo]:mb-16 in-[.bo]:max-w-[1072px] in-[.bo]:[&>div]:mt-0">{inline.after}</div>}
      {editing && <EditDialog cfg={cfg} s={s} row={row} onClose={() => setEditing(false)} />}
    </>;
  }
  if (inline) return <>
    {inline.head(<>{row && (row.deleted
      ? <Button variant="secondary" type="button" disabled={busy} onClick={() => del(false)}>Restore</Button>
      : <Button variant="secondary" type="button" className="text-red-600 dark:text-red-500" disabled={busy} onClick={() => del(true)}>Delete</Button>)}
      <Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></>)}
    {inline.tabs}
    {inline.pane ? <div className="space-y-6">{inline.pane}</div> : null}
    <Card asChild><form hidden={!!inline.pane} onSubmit={e => { e.preventDefault(); void save(); }} noValidate>
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
        {cfg.fields.filter(vis).map((f, i) => f.t === "head"
          ? <h4 key={"h" + i} className="col-span-full mt-2 text-base font-medium text-gray-900 dark:text-gray-50">{f.l}</h4>
          : <FieldBox key={f.k} f={f} v={d[f.k]} set={v => set(f.k, v)} s={s} locked={!!(row && f.lockEdit)} />)}
        {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}</div>
      {inline.after}
    </form></Card></>;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      {/* a fixed size: the window doesn't grow or shrink as fields show and hide; Save stays at the bottom */}
      {/* Foodics pop-up: a fixed header (title, round ×) over the scrolling fields, and a footer with Delete on the left, Close and Save on the right */}
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-0 overscroll-contain text-sm text-gray-700 dark:text-gray-300 flex max-h-[min(88dvh,820px)] w-full flex-col p-0 sm:max-w-2xl in-[.bo]:sm:max-w-[512px]" aria-describedby={undefined}>
        <DialogHeader className="gap-1 border-b border-gray-200 px-5 py-4 pe-16 dark:border-gray-800">
          <DialogTitle>{row ? (row.name && !isBo() ? `Edit ${row.name}` : `Edit ${cfg.one}`) : cfg.addLbl || `Create ${cfg.one}`}</DialogTitle>
          {cfg.note && <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">{cfg.note}</DialogDescription>}
        </DialogHeader>
        <form id="crud-edit" className="min-h-0 flex-1 overflow-y-auto px-5 py-5 in-[.bo]:px-6 in-[.bo]:py-6" onSubmit={e => { e.preventDefault(); setTried(true); void save(); }} noValidate><Tried.Provider value={tried}><div className="grid grid-cols-1 gap-x-6 gap-y-5 in-[.bo]:gap-y-6 sm:grid-cols-2 in-[.bo]:sm:grid-cols-1">
          {cfg.fields.filter(vis).map((f, i) => f.t === "head"
            ? <h4 key={"h" + i} className="col-span-full mt-2 text-base font-medium text-gray-900 dark:text-gray-50">{f.l}</h4>
            : <FieldBox key={f.k} f={f} v={d[f.k]} set={v => set(f.k, v)} s={s} locked={!!(row && f.lockEdit)} />)}
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}</div></Tried.Provider>
        </form>
        <div className="flex flex-col-reverse gap-2 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-end dark:border-gray-800">
          {row && (row.deleted
            ? <Button variant="secondary" type="button" className="sm:me-auto" disabled={busy} onClick={() => del(false)}>Restore</Button>
            : <Button variant="ghost" type="button" className="text-red-600 hover:bg-red-50 sm:me-auto sm:-ms-3 dark:text-red-500 hover:dark:bg-red-950/40" disabled={busy} onClick={() => del(true)}>Delete {cfg.one}</Button>)}
          <Button variant="secondary" type="button" onClick={onClose}>Close</Button>
          <Button type="submit" form="crud-edit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>
  );
}

/** several choices as a dropdown with tick boxes (a field with drop: true); shows the picked names, or "All" when every one is picked */
function MultiDrop({ label, opts, cur, set, ph }: { label: ReactNode; opts: Opt[]; cur: string[]; set: (v: string[]) => void; ph?: string }) {
  const picked = opts.filter(([v]) => cur.includes(v)).map(o => o[1]), all = opts.length > 0 && picked.length === opts.length, f = useListSearch(opts, o => String(o[1] ?? ""));
  if (isBo()) return <>{label}<FxPick multiple placeholder={ph || "Choose..."} value={cur} onChange={set} options={opts.map(([value, l]) => ({ value, label: String(l ?? "") }))} /></>;
  return (
    <Popover onOpenChange={o => { if (!o) f.reset(); }}>{label}
      <PopoverTrigger asChild>
        <Button type="button" variant="secondary" className="flex w-full cursor-pointer items-center justify-between gap-2 py-2 pl-3 pr-7 text-left font-normal text-base sm:text-sm hover:bg-gray-50 dark:hover:bg-gray-950/50">
          <span className={cx("truncate", !picked.length && "text-gray-500 dark:text-gray-400")}>{!picked.length ? ph || "Choose..." : all && opts.length > 1 ? "All" : picked.join(", ")}</span>
          <RiArrowDownSLine className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[var(--radix-popover-trigger-width)] p-2">
        {f.box}{f.none}
        <div className="max-h-64 overflow-y-auto">
          {opts.length > 1 && !f.searching && <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm font-medium text-gray-900 hover:bg-gray-100 dark:text-gray-50 hover:dark:bg-gray-900">
            <Checkbox checked={all} onCheckedChange={c => set(c ? opts.map(o => o[0]) : [])} />All</label>}
          {f.shown.map(([v, l]) => <label key={v} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-gray-900 hover:bg-gray-100 dark:text-gray-50 hover:dark:bg-gray-900">
            <Checkbox checked={cur.includes(v)} onCheckedChange={c => set(c ? [...cur, v] : cur.filter(x => x !== v))} />{l}</label>)}
        </div>
      </PopoverContent>
    </Popover>);
}


function IoMenu({ sets, s, title, onImport }: { sets: IoSet[]; s: S; title: string; onImport: (x: IoSet) => void }) {
  const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button type="button" variant="secondary" className="gap-2"><RiUploadCloud2Line className="size-4" aria-hidden="true" />Import / Export</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        {sets.map(x => <DropdownMenuItem key={"i" + x.name} onSelect={() => onImport(x)}>Import {x.name}</DropdownMenuItem>)}
        <DropdownMenuSeparator />
        {sets.map(x => <DropdownMenuItem key={"e" + x.name} onSelect={() => downloadCsv(title === cap(x.name) ? title : cap(x.name), x.head, x.exp(s).map(r => r.map(v => v == null ? "" : String(v as string | number | boolean | null | undefined))))}>Export {x.name}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>);
}

function ImportDialog({ set, s, onClose }: { set: IoSet; s: S; onClose: () => void }) {
  const [plan, setPlan] = useState<{ ops: IoOp[]; errs: string[] } | null>(null), [busy, setBusy] = useState(false), [done, setDone] = useState(0), [file, setFile] = useState("");
  async function pick(f?: File) {
    if (!f) return; setFile(f.name);
    try { const rows = parseCsv(await f.text()); if (rows.length < 2) return setPlan({ ops: [], errs: ["The file has no rows under the header."] });
      const head = rows[0].map(h => h.trim().toLowerCase());
      setPlan(set.imp(rows.slice(1).map(r => Object.fromEntries(head.map((h, j) => [h, String(r[j] ?? "").trim()]))), s)); }
    catch (e: any) { setPlan({ ops: [], errs: ["Couldn't read the file: " + (e?.message || "it may not be a CSV file.")] }); }
  }
  async function run() {
    if (!plan) return; setBusy(true); const cache: Record<string, string> = {}; let k = 0;
    // what was saved so far, to put back if a row fails: new rows are deleted again, changed rows get their old values
    const undo: { col: string; id: string; old?: Record<string, any> }[] = [];
    try {
      for (const o of plan.ops) { const d = { ...o.data }; if (set.before) await set.before(d, cache);
        if (o.id) { const was = (s[o.col] || []).find(r => r.id === o.id) || {} as Row; undo.push({ col: o.col, id: o.id, old: Object.fromEntries(Object.keys(d).map(x => [x, was[x] ?? null])) }); await put(o.col, o.id, d); }
        else { const id = o.newId || newId(o.col.slice(0, 3)); undo.push({ col: o.col, id }); await put(o.col, id, { ...d, deleted: false }); }
        setDone(++k); }
    } catch (e: any) {
      let back = true;
      for (const u of undo.reverse()) { try { await put(u.col, u.id, u.old || { deleted: true }); } catch { back = false; } }
      if (set.beforeCol) for (const id of Object.values(cache)) { try { await put(set.beforeCol, id, { deleted: true }); } catch { back = false; } }
      setDone(0); setBusy(false);
      return toast(`${e?.message || "Couldn't import"} (at row ${k + 1}). ` + (back ? "Nothing was imported: the rows saved before it were undone." : "Some rows saved before it couldn't be undone. Check the list."), "error");
    }
    try { if (set.after) await set.after(); toast(`${k} row${k === 1 ? "" : "s"} imported`); onClose(); }
    catch (e: any) { toast(e?.message || "Imported, but the last step failed.", "error"); } finally { setBusy(false); }
  }
  const nNew = plan?.ops.filter(o => !o.id).length || 0, nUpd = (plan?.ops.length || 0) - nNew;
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full p-0 sm:max-w-xl" aria-describedby={undefined}>
        <div className="p-6 sm:p-8">
          <DialogHeader className="pr-8 gap-1 sm:gap-2">
            <DialogTitle>Import {set.name}</DialogTitle>
            <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">A CSV file with these columns: {set.head.join(", ")}. Rows that match an existing one (by SKU) change it; the others are added.</DialogDescription>
          </DialogHeader>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild variant="secondary" className="cursor-pointer gap-2"><Label>
              <RiUploadCloud2Line className="size-4" aria-hidden="true" />{file || "Choose a CSV file"}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={e => pick(e.target.files?.[0])} /></Label></Button>
            <Button variant="ghost" type="button" onClick={() => downloadCsv(set.name + " template", set.head, [])}>Download template</Button>
          </div>
          {plan && <div className="mt-5 space-y-3 text-sm">
            <p className="text-gray-900 dark:text-gray-50"><b>{nNew}</b> to add · <b>{nUpd}</b> to change{plan.errs.length ? <> · <b className="text-red-600 dark:text-red-500">{plan.errs.length}</b> with problems (skipped)</> : null}</p>
            {plan.errs.length > 0 && <Callout variant="error" title={`${plan.errs.length} row${plan.errs.length > 1 ? "s" : ""} with problems`}><ul className="max-h-48 space-y-1">
              {plan.errs.slice(0, 100).map((e, i) => <li key={i}>{e}</li>)}{plan.errs.length > 100 && <li>…and {plan.errs.length - 100} more</li>}</ul></Callout>}
          </div>}
          <div className="flex flex-col-reverse gap-3 pt-6 sm:flex-row sm:justify-end">
            <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>Close</Button>
            <Button type="button" disabled={busy || !plan?.ops.length} onClick={run}>{busy ? `Importing ${done}/${plan?.ops.length}…` : `Import ${plan?.ops.length || ""} rows`}</Button>
          </div>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

/** the edit form was submitted once: from then on its empty required fields show red (back office, as Foodics) */
const Tried = createContext(false);
const isBo = () => document.documentElement.classList.contains("bo");

function FieldBox({ f, v, set, s, locked }: { f: CField; v: any; set: (v: any) => void; s: S; locked: boolean }) {
  const full = f.full || f.t === "textarea" || (f.t === "multi" && !f.drop) || f.t === "items" || f.t === "image";
  const tried = useContext(Tried), bo = isBo();
  // a required field still empty shows Tremor's error state; in the back office only once Save was pressed (Foodics)
  const id = "cp-" + f.k, bad = !!f.req && (v == null || v === "") && (!bo || tried);
  const label = <Label htmlFor={id} className="mb-1.5 block font-medium in-[.bo]:mb-1 in-[.bo]:text-[14px] in-[.bo]:leading-6 in-[.bo]:font-normal">{f.l}{f.cur ? ` (${sym()})` : ""}{f.req && <span className="text-red-600 dark:text-red-500">{bo ? "*" : " *"}</span>}</Label>;
  const note = f.note && <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">{f.note}</p>;
  if (f.t === "chk") return (
    <div className={cx("flex w-full flex-row items-center gap-3", full && "col-span-full")}>
      <Switch id={id} checked={!!v} onCheckedChange={c => set(!!c)} disabled={locked} />
      <Label htmlFor={id} className="cursor-pointer text-sm font-normal text-gray-700 dark:text-gray-400">{f.l}</Label>
    </div>);
  if (f.t === "select") { const opts: Opt[] = [...(f.req ? [] : [["__none", "None"] as Opt]), ...(f.opts ? f.opts(s) : [])];   // an optional choice can be cleared with None
    if (bo) return (<div className={cx("flex w-full flex-col", full && "col-span-full")}>{label}
      <FxPick id={id} hasError={bad} disabled={locked} placeholder={f.ph || "Choose..."} value={v || ""} onChange={x => set(x === "__none" ? "" : x)} options={opts.map(([value, l]) => ({ value, label: String(l) }))} />{note}</div>);
    return (<div className={cx("flex w-full flex-col gap-1.5", full && "col-span-full")}>{label}
      <Select value={v || (f.req ? "" : "__none")} onValueChange={x => set(x === "__none" ? "" : x)} disabled={locked}>
        <SelectTrigger id={id} hasError={bad} className="w-full"><SelectValue placeholder={f.ph || "Choose..."} /></SelectTrigger>
        <SelectContent>{opts.map(([value, l]) => <SelectItem key={value} value={value}>{l}</SelectItem>)}</SelectContent>
      </Select>{note}</div>); }
  if (f.t === "multi" && f.drop) { const cur: string[] = Array.isArray(v) ? v : [];
    if (bo) return (<div className={cx("flex w-full flex-col", full && "col-span-full")}>{label}
      <FxPick multiple id={id} hasError={bad} placeholder={f.ph || "Choose..."} value={cur} onChange={set} options={(f.opts ? f.opts(s) : []).filter(o => !o[0].startsWith("@")).map(([value, l]) => ({ value, label: String(l) }))} />{note}</div>);
    return (<div className={cx("flex w-full flex-col gap-1.5", full && "col-span-full")}><MultiDrop label={label} opts={(f.opts ? f.opts(s) : []).filter(o => !o[0].startsWith("@"))} cur={cur} set={set} ph={f.ph} />{note}</div>); }
  if (f.t === "multi") { const opts = f.opts ? f.opts(s) : [], cur: string[] = Array.isArray(v) ? v : [];
    return (<div className="col-span-full flex w-full flex-col gap-1.5">{label}
      <div className="flex flex-wrap gap-2">{opts.map(([value, l]) => { if (value.startsWith("@")) return <h5 key={value} className="mt-3 w-full text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">{value.slice(1)}</h5>; const on = cur.includes(value);
        return <Toggle pressed={on} key={value} onClick={() => set(on ? cur.filter(x => x !== value) : [...cur, value])} className="h-auto min-h-9 py-2">{l}</Toggle>; })}</div>{note}</div>); }
  if (f.t === "items") { const cur: string[] = Array.isArray(v) ? v : [];
    return (<div className="col-span-full flex w-full flex-col gap-1.5">{label}
      <div className="flex flex-col gap-2">{[...cur, ""].map((x, i) => (
        <Input key={i} value={x} placeholder={i === cur.length ? "Add an option" : ""} onChange={e => { const n = [...cur]; if (i === cur.length) n.push(e.target.value); else n[i] = e.target.value; set(n.filter((y, j) => y !== "" || j < n.length - 1)); }} />))}</div>{note}</div>); }
  if (f.t === "phone") { const CCS = ["+961", "+971", "+966", "+974", "+965", "+973", "+968", "+962", "+20", "+90", "+33", "+44", "+1"]; const { cc, num } = splitDial(String(v || ""));
    const mk = (c: string, n: string) => { const d = n.replace(/\D/g, "").replace(/^0+/, ""); return d ? c + d : ""; };
    return (<div className={cx("flex w-full flex-col gap-1.5", full && "col-span-full")}>{label}
      <div className="flex gap-3"><FlagPick iso={isoOfDial(cc)} className="w-32 shrink-0"><SelectNative aria-label="Country code" value={cc} onChange={e => set(mk(e.target.value, num))} className="w-full">{(CCS.includes(cc) ? CCS : [cc, ...CCS]).map(c => <option key={c}>{c}</option>)}</SelectNative></FlagPick>
        <Input id={id} hasError={bad} type="tel" inputMode="tel" placeholder={f.ph || "70 123 456"} value={num} onChange={e => set(mk(cc, e.target.value))} className="flex-1" /></div>{note}</div>); }
  if (f.t === "pin") return (<div className={cx("flex w-full flex-col gap-1.5", full && "col-span-full")}>{label}
    <div className="flex gap-3"><Input id={id} hasError={bad} inputMode="numeric" maxLength={5} placeholder={f.ph || "5 digits"} value={v || ""} onChange={e => set(e.target.value.replace(/\D/g, "").slice(0, 5))} className="flex-1" />
      <Button variant="secondary" type="button" className="h-9" onClick={() => set(String(Math.floor(10000 + Math.random() * 90000)))}>Generate</Button></div>{note}</div>);
  if (f.t === "date") return (<div className={cx("flex w-full flex-col gap-1.5", full && "col-span-full")}>{label}<DateInput value={v || ""} onChange={set} />{note}</div>);
  if (f.t === "textarea") return (<div className="col-span-full flex w-full flex-col gap-1.5">{label}<Textarea id={id} hasError={bad} rows={4} dir="auto" value={v || ""} placeholder={f.ph} onChange={e => set(e.target.value)} />{note}</div>);
  if (f.t === "color") return (<div className="col-span-full flex w-full flex-col gap-1.5">{label}<ColorField value={v || ""} onChange={set} />{note}</div>);
  if (f.t === "image") return (<div className="col-span-full flex w-full flex-col gap-1.5">{label}
    <ImageField value={v || ""} onChange={set} />{note}</div>);
  return (<div className={cx("flex w-full flex-col gap-1.5", full && "col-span-full")}>{label}
    <Input id={id} hasError={bad} type={f.t === "number" ? "number" : "text"} dir={f.t === "number" ? undefined : "auto"} min={f.t === "number" ? 0 : undefined} inputMode={f.t === "number" ? "decimal" : undefined} value={v ?? ""} placeholder={f.ph || (bo ? undefined : f.req ? "Required" : "Optional")} disabled={locked} maxLength={isRef(f) ? REF_MAX : undefined} onChange={e => set(isRef(f) ? refClean(e.target.value) : e.target.value)} />{note}</div>);
}

/** a field's value as text for the read-only record page: choices by their names, Yes / No, amounts with the currency, "—" when empty */
function viewVal(f: CField, v: any, s: S): ReactNode {
  const none = <span className="text-gray-400 dark:text-gray-600">—</span>;
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return f.t === "chk" ? "No" : none;
  const name = (x: any) => (f.opts ? f.opts(s) : []).find(o => o[0] === String(x))?.[1] ?? String(x);
  switch (f.t) {
    case "chk": return v ? "Yes" : "No";
    case "select": return name(v);
    case "multi": { const l = (v as any[]).map(name); return l.length > 6 ? l.slice(0, 5).join(", ") + ` +${l.length - 5} more` : l.join(", "); }
    case "items": return `${(v as any[]).length}`;
    case "color": return <span className="inline-flex items-center gap-2"><span className="size-4 rounded-full border border-gray-300" style={{ background: String(v) }} />{String(v)}</span>;
    case "number": return f.cur ? money(+v) : String(v);
    default: return typeof v === "object" ? JSON.stringify(v) : String(v);
  }
}

/** puts the record's status pill beside its name in the page header (PageHead's #record-badges) */
function TitleBadge({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return slot ? createPortal(children, slot) : <span hidden ref={el => { if (el && !slot) { const x = document.getElementById("record-badges"); if (x) setSlot(x); } }} />;
}
