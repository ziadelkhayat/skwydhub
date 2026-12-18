// Settings → Devices: the POS tablets, kitchen screens, notifiers and customer displays of each store, and one device's
// page (activation code, force sync, copy settings, device settings, deactivate or delete). Same rules and saved fields
// as the old Devices page (devices-lib).
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiArrowLeftLine, RiFileCopyLine, RiRefreshLine, RiSettings3Line } from "@remixicon/react";
import type { ColumnDef } from "@tanstack/react-table";
import { newId, put, useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { ListTable } from "../ui/ListTable";
import { useDeleted } from "../ui/deleted-lib";
import { Block, Err, None } from "../ui/Sections";
import { Fld } from "../ui/Form";
import { Head } from "./Catalog";
import { closeDeviceTill, DEV_TYPES, devRef, devType, newCode, online, OT3, TYPE_NOTE } from "../devices-lib";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });
const refClean = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, "").toUpperCase();
const when = (s?: string) => s ? new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "—";
const Dot = ({ on }: { on: boolean }) => <span className={cx("inline-block size-2 shrink-0 rounded-full", on ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600")} aria-hidden="true" />;

export function Devices() {
  const del1 = useDeleted({ restore: r => put("devices", r.id, { deleted: false, code: newCode(), activatedAt: null }), what: "devices" });
  const devices = useCol("devices"), stores = useCol("branches") || [], brands = useCol("brands") || [], nav = useNavigate(), [add, setAdd] = useState(false);
  const sName = (id?: string) => String(stores.find(b => b.id === id)?.name || "");
  const rows = devices ? devices.filter(live).sort((a, b) => sName(a.branchId).localeCompare(sName(b.branchId)) || String(a.name).localeCompare(String(b.name))) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: d => `${d.name || ""} ${d.reference || ""} ${d.code || ""}`, header: sortHead("Name"), meta: meta("Name"), enableHiding: false,
      cell: ({ row }) => <span className="flex items-center gap-2 font-medium text-gray-900 dark:text-gray-50"><Dot on={online(row.original)} />{row.original.name}</span> },
    { id: "ref", accessorFn: d => d.reference || "—", header: sortHead("Reference"), meta: meta("Reference") },
    { id: "type", accessorFn: d => devType(d.type), header: sortHead("Type"), filterFn: "arrIncludesSome", meta: meta("Type") },
    { id: "store", accessorFn: d => sName(d.branchId) || "—", header: sortHead("Store"), filterFn: "arrIncludesSome", meta: meta("Store") },
    { id: "used", accessorFn: d => (d.activatedAt ? "In use" : "Not activated"), header: sortHead("Status"), filterFn: "arrIncludesSome", meta: meta("Status"),
      cell: ({ row, getValue }) => <Badge variant={row.original.activatedAt ? "success" : "neutral"}>{getValue()}</Badge> },
    { id: "online", accessorFn: d => (online(d) ? "Online" : "Offline"), header: sortHead("Connection"), meta: meta("Connection") },
  ];
  return (
    <>
      <Head title="Devices" desc="Tablets and screens in your stores. Each one is connected with its activation code." onNew={del1.on ? undefined : () => setAdd(true)} label="Add device" extra={del1.button(((devices ? devices.filter(d => d.deleted) : null) || []).length)} />
      <ListTable columns={del1.cols(columns)} data={del1.on ? (devices ? devices.filter(d => d.deleted) : null) : rows} search="name" searchPlaceholder="Search devices..." exportName="Devices" empty={del1.empty("No devices yet.")} onRowClick={del1.on ? undefined : d => { void nav("/settings/devices/" + d.id); }}
        filters={[{ column: "type", title: "Type", type: "checkbox", options: DEV_TYPES.map(([, l]) => ({ label: l, value: l })) },
          { column: "store", title: "Store", type: "checkbox", options: stores.filter(live).map(b => ({ label: String(b.name), value: String(b.name) })) },
          { column: "used", title: "Status", type: "checkbox", options: ["In use", "Not activated"].map(x => ({ label: x, value: x })) }]} />
      {devices && devices.some(d => d.deleted) && <p className="mt-2 text-xs text-gray-500">A restored device gets a new activation code: connect the tablet again with it.</p>}
      {add && devices && <CreateDevice devices={devices} stores={stores} brands={brands} onClose={() => setAdd(false)} onMade={id => { void nav("/settings/devices/" + id); }} />}
    </>
  );
}

function CreateDevice({ devices, stores, brands, onClose, onMade }: { devices: Row[]; stores: Row[]; brands: Row[]; onClose: () => void; onMade: (id: string) => void }) {
  const bs = brands.filter(live);
  const [type, setType] = useState("cashier"), [name, setName] = useState(""), [ref, setRef] = useState(devRef(devices));
  const [brand, setBrand] = useState(bs.length === 1 ? bs[0].id : ""), [branch, setBranch] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const opts = stores.filter(b => live(b) && b.brandId === brand && b.active !== false);
  async function save() {
    const reference = ref.trim().toUpperCase();
    if (!name.trim() || !branch || !reference) return setErr("Type, name, reference and store are required.");
    if (devices.some(x => live(x) && String(x.reference || "").toUpperCase() === reference)) return setErr("Another device already uses this reference.");
    const code = newCode(), master = type === "cashier" && !devices.some(x => live(x) && x.branchId === branch && x.settings?.master), id = newId("dev");
    setBusy(true);
    try { await put("devices", id, { name: name.trim(), reference, type, branchId: branch, code, settings: master ? { master: true } : {} }); onClose(); onMade(id); }
    catch { setErr("Couldn't create the device. Only the owner or an admin can add devices."); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>Add device</DialogTitle><DialogDescription className="mt-1 text-sm">It gets an activation code to type on the tablet.</DialogDescription></DialogHeader>
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Fld id="dv-t" l="Type" req full><Select value={type} onValueChange={setType}><SelectTrigger id="dv-t"><SelectValue /></SelectTrigger><SelectContent>{DEV_TYPES.map(([k, t]) => <SelectItem key={k} value={k}>{t} · {TYPE_NOTE[k]}</SelectItem>)}</SelectContent></Select></Fld>
            <Fld id="dv-n" l="Name" req full><Input id="dv-n" placeholder="e.g. Main cashier" value={name} onChange={e => setName(e.target.value)} /></Fld>
            <Fld id="dv-r" l="Reference" req full><div className="flex gap-2"><Input id="dv-r" maxLength={20} value={ref} onChange={e => setRef(refClean(e.target.value))} /><Button type="button" variant="secondary" onClick={() => setRef(devRef(devices))}>Generate</Button></div></Fld>
            <Fld id="dv-b" l="Brand" req><Select value={brand} onValueChange={v => { setBrand(v); setBranch(""); }}><SelectTrigger id="dv-b"><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{bs.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select></Fld>
            <Fld id="dv-s" l="Store" req><Select value={branch} onValueChange={setBranch} disabled={!brand}><SelectTrigger id="dv-s"><SelectValue placeholder={brand ? "Choose…" : "Pick the brand first"} /></SelectTrigger><SelectContent>{opts.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select></Fld>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Create</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Device() {
  const { id = "" } = useParams(), nav = useNavigate(), devices = useCol("devices"), stores = useCol("branches") || [], brands = useCol("brands") || [];
  const [dlg, setDlg] = useState<"" | "set" | "copy">(""), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  if (!devices) return <p className="text-sm text-gray-500">Loading…</p>;
  const d = devices.find(x => x.id === id && live(x));
  if (!d) return <div className="py-10"><None t="This device wasn't found." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => { void nav("/settings/devices"); }}>Back to devices</Button></div></div>;
  const sName = (sid?: string) => String(stores.find(b => b.id === sid)?.name || ""), st = d.settings || {}, onl = online(d);
  const brand = brands.find(b => b.id === stores.find(x => x.id === d.branchId)?.brandId)?.name;
  const run = async (f: () => Promise<void>, ok: string) => { setErr(""); setMsg(""); try { await f(); setMsg(ok); } catch { setErr("Couldn't save. Only the owner or an admin can change devices."); } };
  const sync = () => { if (confirm("Force sync this device? It reloads all its data as soon as its current order is done.")) void run(() => put("devices", d.id, { settings: { ...st, syncAt: new Date().toISOString() } }), "Sync sent: the device reloads its data."); };
  const deactivate = () => {
    if (!confirm("Deactivate this device? The tablet signs out and gets a new activation code. Its open till is closed as not counted.")) return;
    const code = newCode(); void run(async () => { await put("devices", d.id, { code, activatedAt: null }); await closeDeviceTill(d.id); }, "Deactivated. New activation code " + code + ".");
  };
  const del = () => { if (confirm("Delete this device? Its past orders are kept.")) void run(async () => { await put("devices", d.id, { deleted: true }); await closeDeviceTill(d.id); void nav("/settings/devices"); }, ""); };
  return (
    <>
      <Link to="/settings/devices" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />Devices</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{d.name}</h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-gray-500"><Dot on={onl} />{onl ? "Online" : d.activatedAt ? "Offline" : "Not activated"} · {devType(d.type)} · {sName(d.branchId) || "No store"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className="gap-1.5" onClick={sync}><RiRefreshLine className="-ml-0.5 size-4" aria-hidden="true" />Force sync</Button>
          <Button variant="secondary" className="gap-1.5" onClick={() => setDlg("copy")}><RiFileCopyLine className="-ml-0.5 size-4" aria-hidden="true" />Copy settings</Button>
          <Button variant="secondary" className="gap-1.5" onClick={() => setDlg("set")}><RiSettings3Line className="-ml-0.5 size-4" aria-hidden="true" />Device settings</Button>
        </div>
      </div>
      {msg && <p className="mt-4 text-sm text-emerald-700 dark:text-emerald-500">{msg}</p>}<Err t={err} />
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card><p className="text-sm text-gray-500">Activation code</p>
          <p className={cx("mt-1 font-mono text-2xl tracking-[0.3em]", d.activatedAt ? "text-gray-400 line-through" : "text-blue-600 dark:text-blue-500")}>{d.code || "——————"}</p>
          <p className="mt-1 text-xs text-gray-500">{d.activatedAt ? "Used. Deactivate the device to get a new one." : "Type it on the tablet to connect it."}</p></Card>
        <Card><p className="text-sm text-gray-500">Activated</p><p className="mt-1 font-medium text-gray-900 dark:text-gray-50">{when(d.activatedAt)}</p></Card>
        <Card><p className="text-sm text-gray-500">Last online</p><p className="mt-1 font-medium text-gray-900 dark:text-gray-50">{when(d.lastSeen)}</p></Card>
      </div>
      <div className="mt-12 space-y-12">
        <Block title="Device" desc={`${brand ? brand + " · " : ""}${sName(d.branchId) || "No store"}. Name, reference, type and whether it rings for online orders.`}><EditDevice key={d.id} d={d} devices={devices} /></Block>
        <Block title={d.activatedAt ? "Deactivate" : "Delete"} desc={d.activatedAt ? "Make sure all its orders are uploaded first. The tablet signs out and a new activation code is made." : "Removes this device. Its past orders are kept."}>
          <Button variant="destructive" onClick={d.activatedAt ? deactivate : del}>{d.activatedAt ? "Deactivate device" : "Delete device"}</Button>
        </Block>
      </div>
      {dlg === "set" && <DeviceSettings d={d} onClose={() => setDlg("")} />}
      {dlg === "copy" && <CopySettings d={d} devices={devices} sName={sName} onClose={() => setDlg("")} />}
    </>
  );
}

function EditDevice({ d, devices }: { d: Row; devices: Row[] }) {
  const [name, setName] = useState(String(d.name || "")), [ref, setRef] = useState(String(d.reference || devRef(devices))), [type, setType] = useState(String(d.type || "cashier"));
  const [master, setMaster] = useState(!!d.settings?.master), [err, setErr] = useState(""), [ok, setOk] = useState(""), [busy, setBusy] = useState(false);
  async function save() {
    const reference = ref.trim().toUpperCase(); setOk("");
    if (!name.trim()) return setErr("Enter a name."); if (!reference) return setErr("Enter a reference.");
    if (devices.some(x => live(x) && x.id !== d.id && String(x.reference || "").toUpperCase() === reference)) return setErr("Another device already uses this reference.");
    const m = master && ["cashier", "sub_cashier"].includes(type);
    setBusy(true); setErr("");
    try {
      if (m) for (const o of devices.filter(x => live(x) && x.id !== d.id && x.branchId === d.branchId && x.settings?.master)) await put("devices", o.id, { settings: { ...o.settings, master: false } }); // one per store
      await put("devices", d.id, { name: name.trim(), reference, type, settings: { ...(d.settings || {}), master: m } }); setOk("Saved.");
    } catch { setErr("Couldn't save. Only the owner or an admin can change devices."); }
    setBusy(false);
  }
  return (
    <form noValidate onSubmit={e => { e.preventDefault(); void save(); }} className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
      <Fld id="ed-n" l="Name" req><Input id="ed-n" value={name} onChange={e => setName(e.target.value)} /></Fld>
      <Fld id="ed-r" l="Reference" req><div className="flex gap-2"><Input id="ed-r" maxLength={20} value={ref} onChange={e => setRef(refClean(e.target.value))} /><Button type="button" variant="secondary" onClick={() => setRef(devRef(devices.filter(x => x.id !== d.id)))}>Generate</Button></div></Fld>
      <Fld l="Type" full><div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Type">{DEV_TYPES.map(([k, t]) => (
        <button key={k} type="button" role="radio" aria-checked={type === k} onClick={() => setType(k)}
          className={cx("rounded-md border p-3 text-left", type === k ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10" : "border-gray-300 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900")}>
          <span className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{t}</span><span className="text-xs text-gray-500">{TYPE_NOTE[k]}</span></button>))}</div></Fld>
      <Label className="flex items-start gap-3 sm:col-span-2"><Switch checked={master} onCheckedChange={setMaster} />
        <span><span className="block font-medium">Receives online orders</span><span className="text-xs text-gray-500">Web and call center orders ring on this device. One cashier per store; it also ends the day.</span></span></Label>
      <div className="flex items-center justify-end gap-3 sm:col-span-2">{ok && <span className="text-sm text-emerald-700 dark:text-emerald-500">{ok}</span>}<Err t={err} /><Button type="submit" isLoading={busy}>Save</Button></div>
    </form>
  );
}

function DeviceSettings({ d, onClose }: { d: Row; onClose: () => void }) {
  const s0 = d.settings || {};
  const [v, setV] = useState<Record<string, any>>({ callStart: s0.callStart ?? 1, callReset: s0.callReset ?? "", kitchenLang: s0.kitchenLang || "main", copies: s0.copies || 1, eodEmail: s0.eodEmail || "", shiftEmail: s0.shiftEmail || "",
    kitchenPrinter: s0.kitchenPrinter || "", receiptPrinter: s0.receiptPrinter || "", lockMinutes: s0.lockMinutes ?? 10,
    autoAccept: !!s0.autoAccept, printOnline: !!s0.printOnline, noAutoPrint: s0.noAutoPrint ?? s0.receipt !== "print", printDrawer: !!s0.printDrawer, cashDrawer: s0.cashDrawer ?? true, lockAfterSale: !!s0.lockAfterSale });
  const [off, setOff] = useState<string[]>(OT3.map(x => x[0]).filter(k => !(s0.orderTypes || OT3.map(x => x[0])).includes(k)));
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: any) => setV(p => ({ ...p, [k]: x }));
  const txt = (k: string, l: string, help?: string, type = "text", ph?: string) => <Fld id={"ds-" + k} l={l} help={help}><Input id={"ds-" + k} type={type} placeholder={ph} value={v[k]} onChange={e => set(k, e.target.value)} /></Fld>;
  const tg = (k: string, l: string, help: string) => <Label key={k} className="flex items-start gap-3 sm:col-span-2"><Switch checked={!!v[k]} onCheckedChange={x => set(k, x)} /><span><span className="block font-medium">{l}</span><span className="text-xs text-gray-500">{help}</span></span></Label>;
  async function save() {
    const orderTypes = OT3.map(x => x[0]).filter(k => !off.includes(k));
    if (!orderTypes.length) return setErr("At least one order type must stay on.");
    const callStart = Math.max(1, +v.callStart || 1), callReset = +v.callReset || 0;
    if (callReset && callReset <= callStart) return setErr("The reset number must be bigger than the start number.");
    const settings = { ...s0, orderTypes, callStart, callReset, kitchenLang: v.kitchenLang, copies: Math.max(1, +v.copies || 1), eodEmail: v.eodEmail.trim(), shiftEmail: v.shiftEmail.trim(),
      tables: [], kitchenPrinter: v.kitchenPrinter.trim(), receiptPrinter: v.receiptPrinter.trim(), lockMinutes: Math.max(0, +v.lockMinutes || 0),
      autoAccept: v.autoAccept, printOnline: v.printOnline, noAutoPrint: v.noAutoPrint, receipt: v.noAutoPrint ? "show" : "print", printDrawer: v.printDrawer, cashDrawer: v.cashDrawer, lockAfterSale: v.lockAfterSale };
    setBusy(true); setErr("");
    try { await put("devices", d.id, { settings }); onClose(); } catch { setErr("Couldn't save. Only the owner or an admin can change devices."); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>Device settings</DialogTitle><DialogDescription className="mt-1 text-sm">{d.name}. The device picks these up on its next sync.</DialogDescription></DialogHeader>
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            {txt("callStart", "Call number start", "The number of the day's first order, e.g. 100.", "number")}
            {txt("callReset", "Call number reset", "When reached, numbering starts again from the start number.", "number", "No reset")}
            <Fld l="Order types turned off on this device" full><div className="flex flex-wrap gap-x-5 gap-y-2">{OT3.map(([k, t]) => (
              <Label key={k} className="flex items-center gap-2"><Checkbox checked={off.includes(k)} onCheckedChange={c => setOff(o => c === true ? [...o, k] : o.filter(x => x !== k))} />{t}</Label>))}</div></Fld>
            <Fld id="ds-kl" l="Kitchen ticket language"><Select value={v.kitchenLang} onValueChange={x => set("kitchenLang", x)}><SelectTrigger id="ds-kl"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="main">Main</SelectItem><SelectItem value="localized">Localized</SelectItem><SelectItem value="both">Main and localized</SelectItem></SelectContent></Select></Fld>
            {txt("copies", "Receipt copies", undefined, "number")}
            {txt("eodEmail", "End of day report email", "One address.", "email")}
            {txt("shiftEmail", "Shift report email", "One address, for opening and closing shift reports.", "email")}
            {txt("kitchenPrinter", "Kitchen printer (IP or name)", undefined, "text", "e.g. 192.168.1.50")}
            {txt("receiptPrinter", "Receipt printer (IP or name)", undefined, "text", "Built-in / 192.168.1.51")}
            {txt("lockMinutes", "Lock after (minutes idle)", "0: never.", "number")}
            <div className="border-t border-gray-200 sm:col-span-2 dark:border-gray-800" />
            {tg("autoAccept", "Accept web and API orders automatically", "They go straight to the kitchen. Call center orders are still accepted by hand.")}
            {tg("printOnline", "Print online orders when they arrive", "Call center and web orders.")}
            {tg("noAutoPrint", "Don't print receipts automatically", "After payments or closing orders.")}
            {tg("printDrawer", "Print drawer operations", "A receipt after each cash in or cash out.")}
            {tg("cashDrawer", "Cash drawer connected", "The drawer opens for cash payments.")}
            {tg("lockAfterSale", "Lock after every sale", "The next cashier enters their PIN.")}
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CopySettings({ d, devices, sName, onClose }: { d: Row; devices: Row[]; sName: (id?: string) => string; onClose: () => void }) {
  const list = devices.filter(x => live(x) && x.id !== d.id && (x.type || "cashier") === (d.type || "cashier")).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const [pick, setPick] = useState<string[]>([]), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function go() {
    if (!pick.length) return setErr("Pick at least one device.");
    const { master: _m, syncAt: _s, ...copy } = d.settings || {};
    setBusy(true); setErr("");
    try {
      for (const id of pick) { const t = devices.find(x => x.id === id); await put("devices", id, { settings: { ...JSON.parse(JSON.stringify(copy)), ...(t?.settings?.master ? { master: true } : {}), ...(t?.settings?.syncAt ? { syncAt: t.settings.syncAt } : {}) } }); }
      onClose();
    } catch { setErr("Couldn't copy the settings. Check the connection and try again."); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Copy settings</DialogTitle><DialogDescription className="mt-1 text-sm">Copy {d.name}'s settings to these {devType(d.type)} devices. Their own settings are replaced.</DialogDescription></DialogHeader>
        <div className="mt-4 max-h-72 space-y-1 overflow-y-auto">{!list.length ? <p className="text-sm text-gray-500">No other {devType(d.type)} devices.</p> : list.map(x => (
          <Label key={x.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-900"><Checkbox checked={pick.includes(x.id)} onCheckedChange={c => setPick(p => c === true ? [...p, x.id] : p.filter(y => y !== x.id))} />{x.name}<span className="text-gray-500">{sName(x.branchId)}</span></Label>))}</div>
        <Err t={err} />
        <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button isLoading={busy} disabled={!list.length} onClick={() => { void go(); }}>Copy</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
