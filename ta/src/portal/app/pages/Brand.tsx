// One brand (Settings → Brands → a brand): its details, and its settings in tabs (receipt, call center, cashier app,
// display app, kitchen…) laid out as the Tremor Dashboard template's settings sections. The tabs, fields, defaults and
// checks are the old brand page's (skwyd/pages/brandTabs: BS_TABS, BRAND_DEF, APP_DEF), saved to settings "brand_<id>".
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiArrowLeftLine } from "@remixicon/react";
import { put, softDelete, useCol, type Row } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { APP_DEF, BRAND_DEF, BS_TABS, type Fld } from "@/skwyd/pages/brandTabs";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { TabNavigation, TabNavigationLink } from "@/portal/dashboard/src/components/TabNavigation";
import { Textarea } from "@/portal/insights/src/components/Textarea";
import { EditDrawer } from "../ui/EditDrawer";
import { Err, None } from "../ui/Sections";
import { Info } from "../ui/Info";
import { PickMany } from "../ui/PickMany";

const live = (r: Row) => !r.deleted;
const SOURCES_DEF = ["Phone", "Toters", "NokNok", "Talabat", "WhatsApp", "Walk-in"];
const plain = (h?: string) => (h || "").replace(/<[^>]+>/g, "").replace(/Manage → /g, "Settings → ");
// labels as the portal says them (typos and squeezed units fixed)
const LBL: Record<string, string> = { "Main Langauge": "Main language", "Change Logo": "Logo", "Upload Logo": "Logo", "Upload Background": "Background image",
  "Upload Orders Delay(Minute)": "Upload orders delay (minutes)", "Inactive Users Logout(Minute)": "Inactive users logout (minutes)" };
const nice = (l: string) => { const t = (LBL[l] || l).replace(/dineIn/gi, "dine-in"); return t.charAt(0) + t.slice(1).replace(/\b(?!API\b|CC\b|POS\b|PIN\b)([A-Z])([a-z]+)/g, (_, a, z) => a.toLowerCase() + z); };
// a picture kept in the settings document, made at most 480px (as before)
const shrink = (file: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onerror = rej; r.onload = () => { const im = new Image(); im.onerror = rej; im.onload = () => {
  const s = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/png")); }; im.src = r.result as string; }; r.readAsDataURL(file); });

export default function Brand() {
  const { id = "" } = useParams(), nav = useNavigate(), { staff } = useAuth();
  const brands = useCol("brands"), stores = useCol("branches") || [], sets = useCol("settings"), users = useCol("users") || [], pms = useCol("payment_methods") || [], srcs = useCol("order_sources") || [];
  const [edit, setEdit] = useState(false);
  if (!brands || !sets) return <p className="text-sm text-gray-500">Loading…</p>;
  const b = brands.find(x => x.id === id);
  if (!b) return <div className="py-10"><None t="This brand wasn't found." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => { void nav("/settings/brands"); }}>Back to brands</Button></div></div>;
  const n = stores.filter(x => live(x) && x.brandId === b.id).length, admin = !staff?.role || ["owner", "admin"].includes(String(staff.role));
  return (
    <>
      <Link to="/settings/brands" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />Brands</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{b.name}</h1><p className="mt-1 text-sm text-gray-500">{[b.nameAr, `${n} store${n === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</p></div>
        <Button variant="secondary" onClick={() => setEdit(true)}>Edit details</Button>
      </div>
      <Settings key={b.id} b={b} sets={sets} users={users} pms={pms} srcs={srcs} stores={stores} admin={admin} />
      <EditDrawer col="brands" row={edit ? b : null} title="Brand" fields={[{ k: "name", l: "Brand name", req: true }, { k: "nameAr", l: "Name localized" }]} onClose={() => setEdit(false)}
        onDelete={async r => { if (n) return `Delete this brand's ${n} store${n === 1 ? "" : "s"} first (Settings → Stores).`; await softDelete("brands", r.id); void nav("/settings/brands"); }} />
    </>
  );
}

function Settings({ b, sets, users, pms, srcs, stores, admin }: { b: Row; sets: Row[]; users: Row[]; pms: Row[]; srcs: Row[]; stores: Row[]; admin: boolean }) {
  const co: any = sets.find(x => x.id === "company") || {}, app: any = sets.find(x => x.id === "app") || {}, row: any = sets.find(x => x.id === "brand_" + b.id) || {};
  const saved: Record<string, any> = { ...BRAND_DEF, requireTableGuests: !!app.requireTable, ...APP_DEF, ...app, webOrderRoute: co.webOrderRoute || "branch", webCcAutoAccept: !!co.webCcAutoAccept, ...row };
  saved.ccAcceptWeb = (row.webOrderRoute || co.webOrderRoute) === "callcenter";
  const isAdminRow = (u: Row) => u.role === "owner" || u.role === "admin";
  const sources = (() => { const l = srcs.filter(r => live(r) && String(r.name || "").toUpperCase() !== "POS" && !["WEB", "API", "WEBSITE"].includes(String(r.name || "").trim().toUpperCase()))
    .sort((a, z) => (a.sort ?? 999) - (z.sort ?? 999) || String(a.name).localeCompare(String(z.name))).map(r => String(r.name)); return l.length ? l : SOURCES_DEF; })();
  const tabs = BS_TABS({ users: users.filter(u => live(u) && !isAdminRow(u) && u.active !== false).map(u => [u.id, String(u.name)]), pms: pms.filter(m => live(m) && m.active !== false).map(m => [m.id, String(m.name)]),
    stores: (x: any) => stores.filter(y => y.brandId === x.id).map(y => [y.id, String(y.name)]), groups: [], sources, cur2: co.currency2 || "" });
  const [tab, setTab] = useState(tabs[0][0]), [draft, setDraft] = useState<Record<string, any>>({}), [seen, setSeen] = useState<Set<string>>(new Set([tabs[0][0]]));
  const [err, setErr] = useState(""), [ok, setOk] = useState(""), [busy, setBusy] = useState(false);
  const v = { ...saved, ...draft }, set = (k: string, x: any) => { setOk(""); setDraft(o => ({ ...o, [k]: x })); }, T = tabs.find(t => t[0] === tab) || tabs[0];
  const curL = (t: string) => nice(String(t ?? "")).replace(/\(USD\)/g, "(" + (String(co.currencySymbol || "").trim() || co.currency || "USD") + ")");
  async function save() {
    setErr(""); setOk("");
    // as before: every field of the tabs that were opened is saved, with the changes made
    const d: Record<string, any> = {}; tabs.filter(t => seen.has(t[0])).forEach(t => t[3].forEach(f => { if (f.t !== "info" && (!f.show || f.show(v))) d[f.k] = v[f.k]; })); Object.assign(d, draft);
    if (d.presetTender && !/^\s*\d+(\.\d+)?\s*(,\s*\d+(\.\d+)?\s*)?$/.test(d.presetTender)) return setErr("Preset tendered amounts: up to two numbers separated by a comma, like 50,100");
    if (d.tipsPct && !/^\s*\d+(\.\d+)?(\s*,\s*\d+(\.\d+)?)*\s*$/.test(d.tipsPct)) return setErr("Tips percentages: numbers separated by commas, like 10,20,30");
    if ("ccAcceptWeb" in d) { d.webOrderRoute = d.ccAcceptWeb ? "callcenter" : "branch"; if (!d.ccAcceptWeb) d.webCcAutoAccept = false; delete d.ccAcceptWeb; }
    setBusy(true);
    try { await put("settings", "brand_" + b.id, d); setDraft({}); setOk("Saved."); } catch { setErr("Couldn't save. Only the owner or an admin can change settings."); }
    setBusy(false);
  }
  const field = (f: Fld) => {
    if (f.show && !f.show(v)) return null;
    const id = "bs-" + f.k, tip = [plain(f.n), f.t === "multi" && f.none ? "None chosen: " + f.none + "." : ""].filter(Boolean).join(" ");
    if (f.t === "chk") return (
      <div key={f.k} className="flex items-center justify-between gap-4 py-3">
        <span className="flex items-center gap-1.5"><Label htmlFor={id} className="font-medium">{curL(f.l)}</Label>{tip && <Info text={tip} />}</span>
        <Switch id={id} disabled={!admin} checked={!!v[f.k]} onCheckedChange={x => set(f.k, x)} /></div>);
    let ctl: React.ReactNode;
    if (f.t === "info") ctl = <p className="text-sm text-gray-900 dark:text-gray-50">{plain(f.v!())}</p>;
    else if (f.t === "radio") ctl = (
      <Select value={String(v[f.k] ?? "")} onValueChange={x => set(f.k, x)} disabled={!admin}><SelectTrigger id={id}><SelectValue placeholder="Choose…" /></SelectTrigger>
        <SelectContent>{(f.o as [string, string][]).map(([k, t]) => <SelectItem key={k} value={k}>{t}</SelectItem>)}</SelectContent></Select>);
    else if (f.t === "multi") { const o: [string, string][] = f.o(b), cur: string[] = v[f.k] || [];
      ctl = o.length ? <PickMany opts={o} value={cur} disabled={!admin} ph="Choose…" className="sm:w-full" onAdd={k => set(f.k, [...cur, k])} onRemove={k => set(f.k, cur.filter(x => x !== k))} />
        : <p className="text-sm text-gray-500">Nothing to choose yet.</p>; }
    else if (f.t === "select") { const o = f.o(b) as [string, string][]; ctl = (
      <Select value={String(v[f.k] || "") || "__none"} onValueChange={x => set(f.k, x === "__none" ? "" : x)} disabled={!admin}><SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>{o.map(([k, t]) => <SelectItem key={k || "__none"} value={k || "__none"}>{t}</SelectItem>)}</SelectContent></Select>); }
    else if (f.t === "area") ctl = <Textarea id={id} rows={3} disabled={!admin} value={v[f.k] || ""} onChange={e => set(f.k, e.target.value)} />;
    else if (f.t === "img") ctl = (
      <div className="flex flex-wrap items-center gap-3">{v[f.k] ? <img src={v[f.k]} alt="" className="h-16 max-w-40 rounded-md border border-gray-200 object-contain dark:border-gray-800" /> : <span className="text-sm text-gray-500">No image</span>}
        {admin && <><Button asChild variant="secondary"><label className="cursor-pointer">Choose picture<input type="file" accept="image/*" hidden onChange={e => { const fl = e.target.files?.[0]; if (fl) void shrink(fl).then(x => set(f.k, x), () => setErr("Couldn't read the picture.")); }} /></label></Button>
          {v[f.k] && <Button variant="secondary" onClick={() => set(f.k, "")}>Remove</Button>}</>}</div>);
    else ctl = <Input id={id} type={f.t === "num" ? "number" : "text"} min={f.t === "num" ? 0 : undefined} disabled={!admin} placeholder={f.ph || ""} value={v[f.k] ?? ""}
      onChange={e => set(f.k, f.t === "num" ? (e.target.value === "" ? null : +e.target.value) : e.target.value)} />;
    return (
      <div key={f.k} className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-5 sm:items-start sm:gap-6">
        <span className="flex items-center gap-1.5 sm:col-span-2 sm:pt-2"><Label htmlFor={id} className="font-medium">{curL(f.l)}{f.req && !(f.t === "multi" && f.none) ? <span className="text-red-600 dark:text-red-500"> *</span> : null}</Label>{tip && <Info text={tip} />}</span>
        <div className="min-w-0 sm:col-span-3">{ctl}</div>
      </div>);
  };
  // read-only notes (the secondary currency) are not shown
  const fields = T[3].filter(f => f.t !== "info" && (!f.show || f.show(v))), toggles = fields.filter(f => f.t === "chk"), rest = fields.filter(f => f.t !== "chk");
  return (
    <>
      <TabNavigation className="mt-8 overflow-x-auto">{tabs.map(([k, t]) => (
        <TabNavigationLink key={k} asChild active={k === tab}><button type="button" onClick={() => { setTab(k); setSeen(o => new Set(o).add(k)); }}>{t}</button></TabNavigationLink>))}</TabNavigation>
      {!admin && <p className="mt-6 rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">Only the owner or an admin can change these settings.</p>}
      <div className="mt-8 min-w-0 max-w-4xl">
        <h2 className="font-semibold text-gray-900 dark:text-gray-50">{T[2]}</h2><p className="mt-1 text-sm text-gray-500">For {b.name}, in every store of this brand.</p>
        {rest.length > 0 && <Card className="mt-6 divide-y divide-gray-200 py-1 dark:divide-gray-800">{rest.map(field)}</Card>}
        {toggles.length > 0 && <Card className="mt-4 divide-y divide-gray-200 py-1 dark:divide-gray-800">{toggles.map(field)}</Card>}
        <div className="mt-6 flex items-center justify-end gap-3">{ok && <span className="text-sm text-emerald-700 dark:text-emerald-500">{ok}</span>}<Err t={err} />
          {admin && <Button isLoading={busy} onClick={() => { void save(); }}>Save settings</Button>}</div>
      </div>
    </>
  );
}
