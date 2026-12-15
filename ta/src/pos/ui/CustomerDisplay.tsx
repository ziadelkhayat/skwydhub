"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Customer display: what a device of type Display (Manage → Devices) shows instead of the register. It follows one register of the store
// (picked here once): the items as they're rung up, the totals, and "Thank you" with the change after the sale. Between customers it shows
// the brand's logo on the Display App background (Brand → Display App). It needs a connection: nothing is saved, the register sends what's on its screen.
import { RiComputerLine, RiSettings3Line } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";
import { useEffect, useRef, useState } from "react";
import { cdsTopic, newCdsKey, registersAt, type CdsState } from "../lib/cds";
import { money } from "../lib/pos";
import { appSet } from "../lib/print";
import { useStore } from "../lib/store-lib";
import { nm, t as tr } from "@/lib/i18n";

export function CustomerDisplay() {
  const { S, device, branch, sb, online, write } = useStore();
  const key = String(device?.settings?.cdsKey || ""), follows = String(device?.settings?.cdsFor || "");
  const [st, setSt] = useState<CdsState | null>(null), [pick, setPick] = useState(false), heard = useRef(0), [, tick] = useState(0), fol = useRef(follows);
  fol.current = follows;
  // its own channel key, made once
  useEffect(() => { if (device && !/^[0-9a-f]{32}$/.test(key)) write("devices", device.id, { settings: { cdsKey: newCdsKey() } }, "update", true); }, [device?.id, key]);   // eslint-disable-line react-hooks/exhaustive-deps -- once per device
  // only what the register it follows sends: another register still sending to this key (it followed that one before) is ignored
  useEffect(() => {
    if (!sb || !/^[0-9a-f]{32}$/.test(key)) return;
    const ch = sb.channel(cdsTopic(key), { config: { broadcast: { self: false } } }).on("broadcast", { event: "cds" }, (m: any) => { if (m.payload?.from !== fol.current) return; heard.current = Date.now(); setSt(m.payload as CdsState); }).subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [sb, key]);
  // the register went quiet (closed, offline): back to the welcome screen
  useEffect(() => { const h = setInterval(() => { if (heard.current && Date.now() - heard.current > 15000) { heard.current = 0; setSt(null); } tick(n => n + 1); }, 3000); return () => clearInterval(h); }, []);
  if (!device) return null;
  const regs = registersAt(S, device.branchId), reg = regs.find(r => r.id === follows);
  const follow = (id: string) => { write("devices", device.id, { settings: { cdsFor: id } }, "update", true); setPick(false); setSt(null); };
  if (!reg || pick) return (
    <div className="flex h-full flex-col items-center justify-center gap-6 bg-gray-50 p-8 dark:bg-gray-950">
      <RiComputerLine className="size-12 text-gray-400" aria-hidden="true" />
      <div className="text-center"><h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-50">{tr("Which register is this screen for?")}</h1>
        <p className="mt-1 text-base text-gray-600 dark:text-gray-400">{tr("It shows that register's cart to the customer.")} {branch?.name ? tr("Registers at {store}.", { store: nm(branch) }) : ""}</p></div>
      {regs.length ? <div className="flex max-w-3xl flex-wrap justify-center gap-3">{regs.map(r => <Button key={r.id} variant={r.id === follows ? "primary" : "secondary"} onClick={() => follow(r.id)} className="h-14 min-w-44 px-6 text-lg">{r.name || tr("Register")}</Button>)}</div>
        : <p className="text-base text-gray-600 dark:text-gray-400">{tr("This store has no registers yet. Add one in the back office under Manage → Devices.")}</p>}
      {reg ? <Button variant="ghost" onClick={() => setPick(false)} className="h-12 px-6 text-base">{tr("Back")}</Button> : null}
    </div>);
  const brandId = st?.brandId || branch?.brandId, a = appSet(S, brandId), brand = S.brands.find(b => b.id === brandId);
  const logo = String(a.logo || ""), bg = String(a.displayBg || ""), cur = (n: number) => money(S, n);
  const gear = <button type="button" aria-label={tr("Pick the register")} onClick={() => setPick(true)} className="absolute bottom-3 end-3 rounded-full p-2 text-gray-400 opacity-40 hover:opacity-100 dark:text-gray-500"><RiSettings3Line className="size-5" aria-hidden="true" /></button>;
  const dot = !online ? <span className="absolute start-3 top-3 flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-xs font-medium text-red-600 dark:bg-gray-900/80 dark:text-red-500"><span className="size-2 rounded-full bg-red-500" />{tr("No connection")}</span> : null;
  // between customers, and the thank-you after a sale
  if (!st || st.st === "idle" || st.st === "done" || !st.lines.length) {
    const done = st?.st === "done";
    return (
      <div className="relative flex h-full flex-col items-center justify-center gap-6 overflow-hidden bg-gray-900 bg-cover bg-center p-10 text-center" style={bg ? { backgroundImage: `url("${bg.replace(/"/g, "%22")}")` } : undefined}>
        {bg ? <div className="absolute inset-0 bg-black/35" aria-hidden="true" /> : null}
        <div className="relative flex flex-col items-center gap-5">
          {logo ? <img src={logo} alt={nm(brand)} className="max-h-40 max-w-[22rem] rounded-xl bg-white/90 object-contain p-3" /> : <span className="text-4xl font-semibold text-white">{nm(brand) || nm(branch)}</span>}
          {done ? <><span className="text-6xl font-semibold text-white">{tr("Thank you!")}</span>
            {+(st!.change || 0) > 0 ? <span className="rounded-xl bg-white/90 px-8 py-4 text-3xl font-semibold text-gray-900">{tr("Your change: {amount}", { amount: cur(+st!.change!) })}</span> : null}
            <span className="text-xl text-white/80">{tr("Total paid {amount}", { amount: cur(st!.total) })}</span></>
            : <span className="text-4xl font-semibold text-white">{tr("Welcome")}</span>}
        </div>
        {dot}{gear}
      </div>);
  }
  return (
    <div className="relative flex h-full bg-gray-50 dark:bg-gray-950">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-20 shrink-0 items-center gap-4 border-b border-gray-200 bg-white px-8 dark:border-gray-800 dark:bg-gray-900">
          {logo ? <img src={logo} alt="" className="h-12 max-w-40 object-contain" /> : null}
          <span className="truncate text-2xl font-semibold text-gray-900 dark:text-gray-50">{st.name ? tr("Hello, {name}", { name: st.name }) : nm(brand) || tr("Your order")}</span></header>
        <ul className="min-h-0 flex-1 divide-y divide-gray-200 overflow-y-auto px-8 dark:divide-gray-800">{st.lines.map((l, i) =>
          <li key={i} className={cx("flex items-start gap-4 py-4", i === st.lines.length - 1 && "animate-[pulse_1s_ease-in-out_1]")}>
            <span className="w-14 shrink-0 text-2xl font-semibold tabular-nums text-gray-500 dark:text-gray-400">{+l.q % 1 ? (+l.q).toFixed(3).replace(/0+$/, "") : l.q}×</span>
            <span className="min-w-0 flex-1"><span className="block text-2xl font-medium text-gray-900 dark:text-gray-50">{l.n}</span>{l.m ? <span className="block text-base text-gray-500 dark:text-gray-400">{l.m}</span> : null}</span>
            <span className="shrink-0 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{cur(l.a)}</span></li>)}</ul>
      </section>
      <aside className="flex w-[38%] shrink-0 flex-col justify-end gap-3 border-s border-gray-200 bg-white p-8 dark:border-gray-800 dark:bg-gray-900">
        {([[tr("Subtotal"), st.sub], ...(st.disc ? [[st.discName || tr("Discount"), -st.disc]] : []), ...st.charges.map(c => [c.n, c.a]), ...(st.tax ? [[tr("Tax"), st.tax]] : [])] as [string, number][]).map(([l, v], i) =>
          <div key={i} className="flex justify-between gap-4 text-xl text-gray-600 dark:text-gray-400"><span className="truncate">{l}</span><span className="tabular-nums">{v < 0 ? "−" + cur(-v) : cur(v)}</span></div>)}
        <div className={cx("mt-3 rounded-xl px-6 py-5", st.st === "pay" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-50")}>
          <div className={cx("text-lg font-medium", st.st !== "pay" && "opacity-80")}>{tr(st.st === "pay" ? "Total to pay" : "Total")}</div>
          <div className="text-5xl font-semibold tabular-nums">{cur(st.total)}</div></div>
        {st.taxIn ? <p className="text-base text-gray-500 dark:text-gray-400">{tr("Prices include tax of {amount}", { amount: cur(st.taxIn) })}</p> : null}
      </aside>
      {dot}{gear}
    </div>);
}
