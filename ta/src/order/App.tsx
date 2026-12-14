// Loads the brand and its web menu, then shows the ordering page; or a message when ordering is closed or the address is wrong.
import { useEffect, useState } from "react";
import { RiStore2Line, RiLoader2Fill } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { PREVIEW, loadMenu, type Load } from "./lib/data";
import { applyTheme, onSchemeChange } from "./lib/theme";
import { OrderProvider } from "./lib/provider";
import type { Cfg } from "./lib/types";
import { Page } from "./ui/Page";
import { langDefault, t as tr, useLang } from "./lib/i18n";

function Splash() {
  const s = (window as unknown as { __splash?: { logo?: string; name?: string } }).__splash;
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4" aria-live="polite" aria-label={tr("Loading")}>
      {s?.logo ? <img src={s.logo} alt="" className="size-16 rounded-2xl object-cover" /> : s?.name ? <span className="flex size-16 items-center justify-center rounded-2xl bg-blue-500 text-2xl font-semibold text-white">{s.name.trim()[0]?.toUpperCase()}</span> : null}
      {s?.name && <b className="text-base font-semibold text-gray-900 dark:text-gray-50">{s.name}</b>}
      <RiLoader2Fill role="status" aria-label={tr("Loading")} className="size-6 shrink-0 animate-spin text-blue-500" />
    </div>
  );
}

function Message({ title, text, retry }: { title: string; text?: string; retry?: boolean }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <RiStore2Line className="mx-auto size-10 text-gray-500 dark:text-gray-400" aria-hidden="true" />
        <h1 className="mt-4 text-lg font-semibold text-gray-900 dark:text-gray-50">{title}</h1>
        {text && <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{text}</p>}
        {retry && <Button variant="secondary" className="mt-6" onClick={() => location.reload()}>{tr("Try again")}</Button>}
      </div>
    </div>
  );
}

export default function App() {
  const [load, setLoad] = useState<Load | null>(null);
  useEffect(() => { loadMenu().then(setLoad, () => setLoad({ kind: "error" })); }, []);
  // while the page stays open, the menu is loaded again every 2 minutes and when the customer comes back to it: items marked sold out,
  // prices, opening hours and Web Ordering being turned off show without reloading (a failed reload keeps what's shown)
  const ok = load?.kind === "ok";
  useEffect(() => {
    if (!ok || PREVIEW) return;
    const again = () => { if (document.visibilityState !== "visible") return;
      loadMenu().then(r => { if (r.kind === "ok") setLoad(l => (l?.kind === "ok" && l.closed === r.closed && JSON.stringify(l.m) === JSON.stringify(r.m) ? l : r)); }, () => {}); };
    const x = setInterval(again, 120000); document.addEventListener("visibilitychange", again);
    return () => { clearInterval(x); document.removeEventListener("visibilitychange", again); };
  }, [ok]);
  useEffect(() => {
    if (load?.kind !== "ok") return; const m = load.m;
    applyTheme(m); langDefault(m.cfg.lang, PREVIEW); return onSchemeChange(() => applyTheme(m));
  }, [load]);
  // the back office's live preview sends the settings being edited
  const ready = load?.kind === "ok";
  useEffect(() => {
    if (!PREVIEW || !ready) return;   // asks for the settings once the menu is loaded
    const f = (e: MessageEvent) => { if (e.origin !== location.origin || e.data?.type !== "skwyd-web-cfg") return;
      setLoad(l => (l?.kind === "ok" ? { ...l, m: { ...l.m, cfg: (e.data.cfg || {}) as Cfg }, closed: l.closed === "off" ? undefined : l.closed } : l)); };
    addEventListener("message", f); parent.postMessage({ type: "skwyd-web-ready" }, location.origin);
    return () => removeEventListener("message", f);
  }, [ready]);

  const lang = useLang();   // a change of language draws the page again (the basket and the open window stay)
  if (!load) return <Splash />;
  if (load.kind === "pick") return <Message title={tr("Order from your restaurant")} text={tr("Open the ordering link your restaurant shared with you, or scan the QR code on your table.")} />;
  if (load.kind === "gone") return <Message title={tr("This restaurant isn't taking web orders.")} />;
  if (load.kind === "error") return <Message title={tr("We couldn't load the menu.")} text={tr("Please try again in a moment.")} retry />;
  if (load.closed === "channel") return <Message title={tr("Online ordering isn't available right now.")} text={tr("Please order by phone or visit us.")} />;
  return <OrderProvider m={load.m}><Page key={lang} closed={load.closed === "off"} /></OrderProvider>;
}
