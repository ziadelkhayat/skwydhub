import { RiArrowLeftSLine, RiInformationLine, RiSettings3Line } from "@remixicon/react";
import { Tooltip } from "@/components/tremor/Tooltip";
import { FxPick } from "@/components/tremor/FxPick";
import { Callout } from "@/components/tremor/Callout";
import { PageHead } from "../ui/Record";
import { LineTabs, Section } from "../ui/Section";
import { Label } from "@/components/tremor/Label";
import { Toggle } from "@/components/tremor/Toggle";
import { Checkbox } from "@/components/tremor/Checkbox";
import { SelectNative } from "@/components/tremor/SelectNative";
// A brand's page (Manage → Brands → a brand): its details and Edit Brand, and Settings with the portal's tabs (Receipt, Call Center,
// Cashier App, Display App, Kitchen, Inventory Transactions) saved to settings "brand_<id>", with the same defaults and checks.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Switch } from "@/components/tremor/Switch";
import { Textarea } from "@/components/tremor/Textarea";
import { useAuth } from "@/lib/auth-context";
import { put } from "@/lib/db";
import { fmtDate } from "@/lib/util";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { EditDialog } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { CRUD } from "../crud/configs";
import { EmptyState } from "../ui/EmptyState";
import { toast } from "../ui/toast-lib";
import { APP_DEF, BRAND_DEF, BS_TABS, type Fld } from "./brandTabs";

const SOURCES_DEF = ["Phone", "Toters", "NokNok", "Talabat", "WhatsApp", "Walk-in"];
// a picture kept in the settings document, made at most 480px like the portal
const shrink = (file: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onerror = rej; r.onload = () => { const im = new Image(); im.onerror = rej; im.onload = () => {
  const s = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/png")); }; im.src = r.result as string; }; r.readAsDataURL(file); });

export default function BrandPage() {
  const s = useS(["brands", "branches", "settings", "users", "payment_methods", "order_sources"]), [sp, setSp] = useSearchParams(), nav = useNavigate(), { staff } = useAuth();
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const b = s.brands.find(x => x.id === sp.get("id"));
  if (!b) return <><PageBreadcrumb pageTitle="Brands" /><EmptyState text="This brand wasn't found."><Button type="button" variant="secondary" onClick={() => nav("/brands")}>Brands</Button></EmptyState></>;
  const brs = s.branches.filter(x => x.brandId === b.id && live(x)), settingsOpen = sp.get("settings") === "1";
  if (settingsOpen) return <Settings s={s} b={b} admin={!staff?.role || ["owner", "admin"].includes(staff.role)} back={() => { const n = new URLSearchParams(sp); n.delete("settings"); setSp(n); }} />;
  return <>
    <PageBreadcrumb pageTitle="Brands" current={b.name} />
    {/* the brand opens on its edit fields (as an item does) */}
    <EditDialog key={b.id} cfg={CRUD.brands} s={s} row={b} onClose={() => nav("/brands")} inline={{
      head: btns => <PageHead back={<><Button asChild variant="secondary" className="gap-1.5 px-2.5 py-1.5"><Link to="/brands"><RiArrowLeftSLine className="size-4" />Brands</Link></Button></>} title={<>{b.name}</>} actions={<><Button type="button" variant="secondary" onClick={() => { const n = new URLSearchParams(sp); n.set("settings", "1"); setSp(n); scrollTo(0, 0); }} className="gap-2"><RiSettings3Line className="size-5" />Settings</Button>{btns}</>} />,
      after: <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 border-t border-gray-200 pt-6 in-[.bo]:mt-0 in-[.bo]:rounded-lg in-[.bo]:border-0 in-[.bo]:bg-white in-[.bo]:p-6 in-[.bo]:shadow-(--shadow-fx) dark:in-[.bo]:bg-gray-950 sm:grid-cols-2 dark:border-gray-800">{[["Stores", String(brs.length)], ["Created", fmtDate(b.createdAt)]].map(([l, v]) =>
        <div key={l}><dt className="text-sm text-gray-500 dark:text-gray-400">{l}</dt><dd className="mt-1 text-sm font-medium text-gray-900 dark:text-gray-50">{v}</dd></div>)}</dl>,
    }} />
  </>;
}

function Settings({ s, b, admin, back }: { s: Record<string, any[]>; b: any; admin: boolean; back: () => void }) {
  const co: any = s.settings.find(x => x.id === "company") || {}, app: any = s.settings.find(x => x.id === "app") || {}, row: any = s.settings.find(x => x.id === "brand_" + b.id) || {};
  const saved = { ...BRAND_DEF, requireTableGuests: !!app.requireTable, ...APP_DEF, ...app, webOrderRoute: co.webOrderRoute || "branch", webCcAutoAccept: !!co.webCcAutoAccept, ...row };
  saved.ccAcceptWeb = (row.webOrderRoute || co.webOrderRoute) === "callcenter";
  const isAdminRow = (u: any) => u.role === "owner" || u.role === "admin";
  const sources = (() => { const l = s.order_sources.filter(r => live(r) && String(r.name || "").toUpperCase() !== "POS" && !["WEB", "API", "WEBSITE"].includes(String(r.name || "").trim().toUpperCase())).sort((a, z) => (a.sort ?? 999) - (z.sort ?? 999) || String(a.name).localeCompare(String(z.name))).map(r => r.name); return l.length ? l : SOURCES_DEF; })();
  const tabs = BS_TABS({ users: s.users.filter(u => live(u) && !isAdminRow(u) && u.active !== false).map(u => [u.id, u.name]), pms: s.payment_methods.filter(m => live(m) && m.active !== false).map(m => [m.id, m.name]),
    stores: (x: any) => s.branches.filter(y => y.brandId === x.id).map(y => [y.id, y.name]), groups: [], sources, cur2: co.currency2 || "" });
  const [tab, setTab] = useState(tabs[0][0]), [draft, setDraft] = useState<Record<string, any>>({}), [seen, setSeen] = useState<Set<string>>(new Set([tabs[0][0]])), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const v = { ...saved, ...draft }, set = (k: string, x: any) => setDraft(o => ({ ...o, [k]: x })), T = tabs.find(t => t[0] === tab) || tabs[0];
  const curL = (t: string) => String(t ?? "").replace(/\(USD\)/g, "(" + (String(co.currencySymbol || "").trim() || co.currency || "USD") + ")");
  async function save() {
    setErr("");
    // like the portal: every field of the tabs that were opened is saved, with the changes made
    const d: Record<string, any> = {}; tabs.filter(t => seen.has(t[0])).forEach(t => t[3].forEach(f => { if (f.t !== "info" && (!f.show || f.show(v))) d[f.k] = v[f.k]; })); Object.assign(d, draft);
    if (d.presetTender && !/^\s*\d+(\.\d+)?\s*(,\s*\d+(\.\d+)?\s*)?$/.test(d.presetTender)) return setErr("Preset tendered amounts: up to two numbers separated by a comma, like 50,100");
    if (d.tipsPct && !/^\s*\d+(\.\d+)?(\s*,\s*\d+(\.\d+)?)*\s*$/.test(d.tipsPct)) return setErr("Tips percentages: numbers separated by commas, like 10,20,30");
    if ("ccAcceptWeb" in d) { d.webOrderRoute = d.ccAcceptWeb ? "callcenter" : "branch"; if (!d.ccAcceptWeb) d.webCcAutoAccept = false; delete d.ccAcceptWeb; }
    setBusy(true); try { await put("settings", "brand_" + b.id, d); setDraft({}); toast("Settings saved"); } catch { setErr("Couldn't save. Only the owner or an admin can change settings."); } finally { setBusy(false); }
  }
  const bo = document.documentElement.classList.contains("bo");
  // Foodics settings: help behind a grey ⓘ beside the label, choices as dropdowns, ticks as checkboxes, no lines between rows
  const tip = (n?: string) => n ? <Tooltip content={n.replace(/<[^>]+>/g, "")} side="top" asChild className="max-w-xs"><button type="button" aria-label={n.replace(/<[^>]+>/g, "")} className="inline-flex text-gray-500 dark:text-gray-400"><RiInformationLine className="size-4" aria-hidden="true" /></button></Tooltip> : null;
  const boField = (f: Fld) => {
    if (f.show && !f.show(v)) return null;
    if (f.t === "chk") return <div key={f.k} className="flex items-center gap-2.5"><Checkbox id={"bs-" + f.k} disabled={!admin} checked={!!v[f.k]} onCheckedChange={x => set(f.k, !!x)} />
      <Label htmlFor={"bs-" + f.k} className="text-sm text-gray-900 dark:text-gray-50">{curL(f.l)}</Label>{tip(f.n)}</div>;
    let ctl: React.ReactNode;
    if (f.t === "radio") ctl = <FxPick value={String(v[f.k] ?? "")} onChange={x => set(f.k, x)} options={(f.o as [string, string][]).map(([value, label]) => ({ value, label }))} />;
    else if (f.t === "multi") { const o: [string, string][] = f.o(b);
      ctl = <FxPick multiple value={v[f.k] || []} onChange={x => set(f.k, x)} options={o.map(([value, label]) => ({ value, label }))} placeholder={f.none ? "Any" : undefined} />; }
    else return field(f, true);
    return <div key={f.k}><div className="mb-1.5 flex items-center gap-1.5"><Label className="text-sm text-gray-900 dark:text-gray-50">{curL(f.l)}{f.req ? <span className="text-red-600 dark:text-red-500">*</span> : null}</Label>{tip(f.n)}</div>{ctl}</div>;
  };
  const field = (f: Fld, inBo?: boolean) => {
    if (f.show && !f.show(v)) return null;
    const lab = <Label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">{curL(f.l)}{f.req ? <span data-req className="text-red-600 dark:text-red-500"> *</span> : null}</Label>;
    const help = f.n ? <p className="mb-2 text-xs text-gray-500 dark:text-gray-400" dangerouslySetInnerHTML={{ __html: f.n }} /> : null;
    if (f.t === "chk") return <div key={f.k} className="flex items-start gap-3 border-b border-gray-100 py-4 dark:border-gray-800"><Switch size="small" className="mt-0.5" disabled={!admin} checked={!!v[f.k]} onCheckedChange={x => set(f.k, x)} aria-label={f.l} /><div><b className="block text-sm font-medium text-gray-900 dark:text-gray-50">{curL(f.l)}</b>{help}</div></div>;
    let ctl: React.ReactNode;
    if (f.t === "info") ctl = <p className="text-sm text-gray-900 dark:text-gray-50">{f.v!()}</p>;
    else if (f.t === "radio") ctl = <div className="flex flex-wrap gap-2">{(f.o as [string, string][]).map(([k, t]) => <Toggle pressed={String(v[f.k]) === k} key={k} disabled={!admin} onClick={() => set(f.k, k)} className="h-auto min-h-9 py-2">{t}</Toggle>)}</div>;
    else if (f.t === "multi") { const o: [string, string][] = f.o(b), cur: string[] = v[f.k] || [];
      ctl = <>{o.length ? <div className="flex flex-wrap gap-x-5 gap-y-2">{o.map(([k, t]) => <Label key={k} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><Checkbox disabled={!admin} checked={cur.includes(k)} onCheckedChange={(chk) => set(f.k, chk ? [...cur, k] : cur.filter(x => x !== k))} />{t}</Label>)}</div> : <p className="text-sm text-gray-500 dark:text-gray-400">Nothing to pick yet.</p>}
        {f.none && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Nothing ticked: {f.none}.</p>}</>; }
    else if (f.t === "select") ctl = <SelectNative aria-label={curL(f.l)} disabled={!admin} value={String(v[f.k] || "")} onChange={e => set(f.k, e.target.value)}>{(f.o(b) as [string, string][]).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</SelectNative>;
    else if (f.t === "area") ctl = <Textarea aria-label={curL(f.l)} rows={3} disabled={!admin} value={v[f.k] || ""} onChange={e => set(f.k, e.target.value)} />;
    else if (f.t === "img") ctl = <div className="flex flex-wrap items-center gap-3">{v[f.k] ? <img src={v[f.k]} alt="" className="h-16 max-w-40 rounded-lg border border-gray-200 object-contain dark:border-gray-800" /> : <span className="text-sm text-gray-500 dark:text-gray-400">No image</span>}
      {admin && <><Button asChild variant="secondary" className="cursor-pointer gap-2"><Label>Choose photo<input type="file" accept="image/*" hidden onChange={async e => { const fl = e.target.files?.[0]; if (fl) { try { set(f.k, await shrink(fl)); } catch { toast("Couldn't read the picture.", "error"); } } }} /></Label></Button>
        {v[f.k] && <Button type="button" variant="secondary" onClick={() => set(f.k, "")} className="gap-1.5 px-2.5 py-1.5">Remove</Button>}</>}</div>;
    else ctl = <Input aria-label={curL(f.l)} type={f.t === "num" ? "number" : "text"} min={f.t === "num" ? 0 : undefined} disabled={!admin} placeholder={f.ph || ""} value={v[f.k] ?? ""} onChange={e => set(f.k, f.t === "num" ? (e.target.value === "" ? null : +e.target.value) : e.target.value)} />;
    if (inBo) return <div key={f.k}><div className="mb-1.5 flex items-center gap-1.5"><Label className="text-sm text-gray-900 dark:text-gray-50">{curL(f.l)}{f.req ? <span className="text-red-600 dark:text-red-500">*</span> : null}</Label>{tip(f.n)}</div>{ctl}</div>;
    return <div key={f.k} className="border-b border-gray-100 py-4 dark:border-gray-800">{lab}{help}{ctl}</div>;
  };
  return <>
    <PageBreadcrumb pageTitle="Brands" current={b.name + " · Settings"} />
    <PageHead back={<><Button type="button" variant="secondary" onClick={back} className="gap-1.5 px-2.5 py-1.5"><RiArrowLeftSLine className="size-4" />{b.name}</Button></>} title={<>{b.name} · Settings</>} />
    <LineTabs className="mb-8" value={tab} onChange={k => { setTab(k); setSeen(o => new Set(o).add(k)); }} items={tabs.map(([k, t]) => [k, t])} />
    {!admin && <Callout className="mb-6" variant="warning" title="Only the owner or an admin can change settings." />}
    {bo ? <Section title={T[2]} desc={b.name} className="in-[.bo]:max-w-[780px]">
      <div className="space-y-6">{T[3].map(boField)}</div>
      {err && <p className="mt-4 text-sm text-red-600">{err}</p>}
      {admin && <div className="mt-6"><Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save Changes"}</Button></div>}
    </Section> : <Section title={T[2]} desc={b.name}>
      <div className="[&>div:first-child]:pt-0 [&>div:last-child]:border-0 [&>div:last-child]:pb-0">{T[3].map(f => field(f))}</div>
      {err && <p className="mt-4 text-sm text-red-600">{err}</p>}
      {admin && <div className="mt-6 flex justify-end"><Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save settings"}</Button></div>}
    </Section>}
  </>;
}
