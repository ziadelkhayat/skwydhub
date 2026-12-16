import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Switch } from "@/components/tremor/Switch";
import { Label } from "@/components/tremor/Label";
import { put, type Row } from "@/lib/db";
import { useState } from "react";
import { RiCloseLine, RiTranslate2 } from "@remixicon/react";
import { SegTabs } from "../ui/SegTabs";
import { askYes } from "../ui/confirm-lib";
import { toast } from "../ui/toast-lib";
import { live, useS } from "./crud-lib";
import { t as tr, nm } from "@/lib/i18n";

// Catalog → Arabic Names: every category, item, modifier and option with its English name next to a box for its Arabic
// name, so a whole menu can be filled in at once. Arabic screens (ordering site, call center, orders) show the Arabic name
// where there is one and the English name where it is left blank.
export type ArKind = "categories" | "products" | "modifiers" | "modifier_options";
// "menus": the categories of each sales channel menu (Web Ordering, Call Center, POS, marketplaces), which keep their own copies
type Tab = ArKind | "menus";
const KINDS: [Tab, string][] = [["categories", "Categories"], ["menus", "Menu Categories"], ["products", "Items"], ["modifiers", "Modifiers"], ["modifier_options", "Options"]];
const colOf = (t: Tab): ArKind => t === "menus" ? "categories" : t;
const CH_KIND: Record<string, string> = { pos: "POS", callcenter: "Call Center", online: "Web Ordering" };
const byName = (a: Row, b: Row) => String(a.name || "").localeCompare(String(b.name || ""));

export function ArNamesButton({ kind }: { kind: ArKind }) {
  const [open, setOpen] = useState(false);
  return <>
    {/* only the icon on phones, so Add stays on screen */}
    <Button type="button" variant="secondary" onClick={() => setOpen(true)} aria-label={tr("Arabic Names")} title={tr("Arabic Names")} className="gap-2 h-[30px] py-1 max-sm:px-2"><RiTranslate2 className="size-4 shrink-0" aria-hidden="true" /><span className="max-sm:hidden">{tr("Arabic Names")}</span></Button>
    {open && <ArNamesDialog kind={kind} onClose={() => setOpen(false)} />}
  </>;
}

function ArNamesDialog({ kind, onClose }: { kind: ArKind; onClose: () => void }) {
  const s = useS(["categories", "products", "modifiers", "modifier_options", "brands", "settings"]);
  const [tab, setTab] = useState<Tab>(kind), [q, setQ] = useState(""), [missing, setMissing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [done, setDone] = useState(0);
  const key = (k: ArKind, id: string) => k + ":" + id;
  const rowsOf = (k: Tab) => !s ? [] : s[colOf(k)].filter(r => live(r) && (k === "menus" ? !!r.channel : !(k === "categories" && r.channel))).sort(byName);
  // a row counts as missing from what is saved, so it doesn't jump out of the "Missing only" list while it is being typed
  const left = (k: Tab) => rowsOf(k).filter(r => !String(r.nameAr || "").trim()).length;
  const chName = (c: string) => { const x = ((s?.settings.find(x => x.id === "sales_channels") as any)?.list || []).find((x: any) => (x.code || x.kind) === c); return (x && nm(x)) || (CH_KIND[c] ? tr(CH_KIND[c]) : c.startsWith("int_") ? tr("Marketplace") : c); };
  const sub = (r: Row) => !s ? "" : tab === "menus" ? [chName(String(r.channel)), nm(s.brands.find(b => b.id === r.brandId))].filter(Boolean).join(" · ") : tab === "products" ? nm(s.categories.find(c => c.id === r.categoryId)) : tab === "modifier_options" ? nm(s.modifiers.find(m => m.id === r.modifierId)) : "";
  const qt = q.trim().toLowerCase();
  const list = rowsOf(tab).filter(r => (!missing || !String(r.nameAr || "").trim()) && (!qt || (r.name + " " + (r.nameAr || "") + " " + sub(r)).toLowerCase().includes(qt)));
  const changes = !s ? [] : Object.entries(draft).map(([k, v]) => { const [col, id] = k.split(":") as [ArKind, string], r = s[col].find(x => x.id === id);
    return r && v.trim() !== String(r.nameAr || "").trim() ? { col, id, v: v.trim() } : null; }).filter(Boolean) as { col: ArKind; id: string; v: string }[];

  async function save() {
    setBusy(true); setDone(0); let n = 0;
    try { for (const c of changes) { await put(c.col, c.id, { nameAr: c.v }); n++; setDone(n); }
      toast(n === 1 ? tr("1 Arabic name saved") : tr("{n} Arabic names saved", { n })); setDraft({}); }
    catch (e: any) { toast(tr("Stopped after {n}: {x}", { n, x: e?.message || tr("couldn't save") }), "error"); } finally { setBusy(false); }
  }
  async function close() { if (busy) return; if (changes.length && !(await askYes(changes.length === 1 ? tr("Close without saving 1 change?") : tr("Close without saving {n} changes?", { n: changes.length }), tr("Close"), true))) return; onClose(); }
  // Enter goes to the next box, so a list can be typed in one go
  const next = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key !== "Enter") return; e.preventDefault();
    const all = [...document.querySelectorAll<HTMLInputElement>("[data-ar-name]")], i = all.indexOf(e.currentTarget); all[i + 1]?.focus(); };

  return (
    <Dialog open onOpenChange={o => !o && void close()}>
      <DialogContent onInteractOutside={e => e.preventDefault()} className="flex max-h-[min(88dvh,820px)] w-full flex-col gap-0 overscroll-contain p-0 text-sm text-gray-700 dark:text-gray-300 sm:max-w-2xl">
        <div className="space-y-4 border-b border-gray-200 p-6 pb-4 dark:border-gray-800">
          <DialogHeader className="pe-8 gap-1 sm:gap-2"><DialogTitle>{tr("Arabic Names")}</DialogTitle>
            <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">{tr("Arabic screens show the Arabic name. Where it is blank, they show the English name.")}</DialogDescription></DialogHeader>
          <SegTabs value={tab} onChange={v => setTab(v as Tab)} items={KINDS.map(([k, l]) => [k, <span key={k}>{tr(l)}{s && left(k) ? <span className="ms-1.5 text-xs text-gray-500 dark:text-gray-400">({tr("{n} missing", { n: left(k) })})</span> : null}</span>])} />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input type="search" placeholder={tr("Search")} aria-label={tr("Search names")} value={q} onChange={e => setQ(e.target.value)} className="sm:flex-1" />
            <div className="flex items-center gap-2"><Switch id="ar-missing" checked={missing} onCheckedChange={setMissing} /><Label htmlFor="ar-missing">{tr("Missing only")}</Label></div>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6">
          {!s ? <p className="py-10 text-center text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>
            : !list.length ? <p className="py-10 text-center text-gray-500 dark:text-gray-400">{tr(missing && !q.trim() ? "Every one has an Arabic name." : "Nothing matches.")}</p>
            : <ul className="divide-y divide-gray-200 dark:divide-gray-800">{list.map(r => { const k = key(colOf(tab), r.id), v = draft[k] ?? String(r.nameAr || ""), sb = sub(r);
              return <li key={k} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-2 sm:items-center sm:gap-4">
                <label htmlFor={"ar-" + k} className="min-w-0"><span className="block truncate font-medium text-gray-900 dark:text-gray-50">{r.name}</span>{sb && <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{sb}</span>}</label>
                <Input id={"ar-" + k} data-ar-name dir="rtl" lang="ar" placeholder="الاسم بالعربي" value={v} disabled={busy} enterKeyHint="next" onKeyDown={next} onChange={e => { const x = e.target.value; setDraft(d => ({ ...d, [k]: x })); }} />
              </li>; })}</ul>}
        </div>
        <div className="flex flex-col-reverse gap-3 border-t border-gray-200 p-6 pt-4 dark:border-gray-800 sm:flex-row sm:items-center sm:justify-end">
          <p aria-live="polite" className="text-gray-500 dark:text-gray-400 sm:me-auto">{busy ? tr("Saving {n} of {m}…", { n: done, m: changes.length }) : changes.length === 1 ? tr("1 change not saved yet") : changes.length ? tr("{n} changes not saved yet", { n: changes.length }) : tr("No changes")}</p>
          <Button variant="secondary" type="button" disabled={busy} onClick={() => void close()}>{tr("Close")}</Button>
          <Button type="button" disabled={busy || !changes.length} onClick={() => void save()}>{busy ? tr("Saving…") : tr("Save")}</Button>
        </div>
        <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose>
      </DialogContent>
    </Dialog>);
}
