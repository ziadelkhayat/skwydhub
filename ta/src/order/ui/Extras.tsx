// Around the page: scanning the table QR code, installing as an app (home-screen icon), back to top, a shared item link.
import { RiArrowUpSLine, RiCloseLine, RiShareLine } from "@remixicon/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/tremor/Button";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { PREVIEW, lsGet, lsSet, qrBranch, qrTable } from "../lib/data";
import { useOrder } from "../lib/store";
import { accOf, appIcon } from "../lib/theme";
import { t as tr } from "../lib/i18n";

// ---------- the table QR code, with the camera ----------
type Det = { detect(v: HTMLVideoElement): Promise<{ rawValue?: string }[]> };
type JsQR = (d: Uint8ClampedArray, w: number, h: number, o: object) => { data?: string } | null;
const qrLib = () => { const w = window as unknown as { jsQR?: JsQR }; return w.jsQR ? Promise.resolve(w.jsQR) : new Promise<JsQR>((ok, no) => { const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js"; sc.onload = () => ok(w.jsQR!); sc.onerror = no; document.head.appendChild(sc); }); };

export function QrScan({ onClose }: { onClose: () => void }) {
  const o = useOrder(), v = useRef<HTMLVideoElement>(null), [msg, setMsg] = useState(""), stop = useRef(() => {});
  const handle = (txt: string) => {
    let u: URL | null; try { u = new URL(txt, location.href); } catch { u = null; }
    // only links to this site or the ordering site are followed (never javascript: or another website); anything else is read as a bare table number
    if (u && u.origin !== location.origin && !(u.protocol === "https:" && /^(dev\.)?order\.skwydhub\.com$/.test(u.hostname))) u = null;
    const tb = u?.searchParams.get("table"), br = u?.searchParams.get("branch"), bd = u?.searchParams.get("brand");
    if (!u || (!tb && !br)) { const t = String(txt).trim(); if (/^\w{1,8}$/.test(t)) { o.setTableNo(t); onClose(); return true; } return false; }
    if (bd && bd !== o.m.brand.id) { location.href = u.href; return true; }   // another brand's table
    if (br && o.m.branches.some(b => b.id === br) && br !== o.branchId) o.pickBranch(br);
    if (tb) o.setTableNo(tb); onClose(); return true;
  };
  useEffect(() => {
    let raf = 0, stream: MediaStream | null = null, dead = false;
    stop.current = () => { dead = true; cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); };
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setMsg(tr("This browser can't open the camera. Use your phone's camera app to scan the code."));
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }); } catch { return setMsg(tr("Camera access was blocked. Allow camera access for this site and try again.")); }
      if (dead || !v.current) { stream.getTracks().forEach(t => t.stop()); return; }
      v.current.srcObject = stream; try { await v.current.play(); } catch { /* autoplay */ }
      let det: Det | null = null, jq: JsQR | null = null;
      const BD = (window as unknown as { BarcodeDetector?: new (o: object) => Det }).BarcodeDetector;
      if (BD) { try { det = new BD({ formats: ["qr_code"] }); } catch { det = null; } }
      if (!det) { try { jq = await qrLib(); } catch { return setMsg(tr("Couldn't load the scanner. Check your connection and try again.")); } }
      const cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true }); let busy = false, last = "";
      const tick = async () => { const el = v.current; if (dead || !el) return;
        if (!busy && el.readyState >= 2 && el.videoWidth) { busy = true; let txt: string | null = null;
          try { if (det) txt = (await det.detect(el))[0]?.rawValue || null; else if (jq && cx) { const w = Math.min(640, el.videoWidth), h = Math.round((w * el.videoHeight) / el.videoWidth); cv.width = w; cv.height = h; cx.drawImage(el, 0, 0, w, h); txt = jq(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" })?.data || null; } } catch { /* next frame */ }
          busy = false;
          if (txt && txt !== last) { last = txt; navigator.vibrate?.(60); if (handle(txt)) return; setMsg(tr("That isn't a table code. Try the QR code on your table.")); } }
        raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    })();
    return () => stop.current();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the camera starts once; the code found is handled with what is on screen then
  }, []);
  return <div className="fixed inset-0 z-[60] bg-black" role="dialog" aria-label={tr("Scan table QR code")}>
    <video ref={v} playsInline muted autoPlay className="size-full object-cover" />
    <div className="pointer-events-none absolute top-1/2 left-1/2 size-60 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.45)]" />
    <Button variant="ghost" type="button" onClick={onClose} aria-label={tr("Close")} className="absolute top-4 end-4 size-10 rounded-full border-0 bg-white/90 p-0 text-gray-900 hover:bg-white/90 dark:text-gray-900 dark:hover:bg-white/90"><RiCloseLine className="size-6" /></Button>
    <div className="absolute inset-x-6 bottom-12 mx-auto max-w-sm" aria-live="polite">{msg ? <Callout role="alert" variant="error" title={msg} className="px-3 py-2.5 dark:bg-red-950" />
      : <p className="text-center text-sm font-medium text-white">{tr("Point your camera at the QR code on your table")}</p>}</div>
  </div>;
}

// ---------- install as an app ----------
const STANDALONE = matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const iOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), mobile = iOS || /android/i.test(navigator.userAgent);
type BIP = Event & { prompt(): void; userChoice: Promise<{ outcome: string }> };

export function InstallBar() {
  const o = useOrder(), { m } = o, IK = "skwyd_inst_" + m.brand.id, [kind, setKind] = useState<"" | "ios" | "prompt">(""), evt = useRef<BIP | null>(null), t = m.cfg.theme || {};
  // the home-screen app: the brand's name, colour and logo
  useEffect(() => {
    if (PREVIEW) return;
    const start = location.origin + location.pathname + "?brand=" + encodeURIComponent(m.brand.id) + (qrBranch ? "&branch=" + encodeURIComponent(qrBranch) + (qrTable ? "&table=" + encodeURIComponent(qrTable) : "") : "");
    const i192 = appIcon(m, 192), i512 = appIcon(m, 512), typ = /^data:/.test(i192) ? { type: "image/png" } : {};
    const mf = { name: m.brand.name, short_name: m.brand.name.length > 12 ? m.brand.name.split(/\s+/)[0] : m.brand.name, description: m.cfg.tagline || "Order online", id: start, start_url: start, scope: location.origin + location.pathname.replace(/[^/]*$/, ""),
      display: "standalone", orientation: "portrait", background_color: t.bg === "dark" ? "#0f0e13" : "#ffffff", theme_color: accOf(t),
      icons: [{ src: i192, sizes: "192x192", ...typ, purpose: "any" }, { src: i512, sizes: "512x512", ...typ, purpose: "any maskable" }] };
    const link = (rel: string) => { let l = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`); if (!l) { l = document.createElement("link"); l.rel = rel; document.head.appendChild(l); } return l; };
    link("manifest").href = "data:application/manifest+json," + encodeURIComponent(JSON.stringify(mf)); link("apple-touch-icon").href = appIcon(m, 180);
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", mf.short_name);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the app manifest is made again only when the menu changes
  }, [m]);
  useEffect(() => {
    if (STANDALONE || PREVIEW) return;
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
    const show = (k: "ios" | "prompt") => { if (+lsGet(IK, 0) > Date.now()) return; setKind(k); };
    const bip = (e: Event) => { e.preventDefault(); evt.current = e as BIP; if (mobile) setTimeout(() => show("prompt"), 2500); };
    const inst = () => { setKind(""); lsSet(IK, Date.now() + 3650 * 864e5); };
    addEventListener("beforeinstallprompt", bip); addEventListener("appinstalled", inst);
    const x = iOS && /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent) ? setTimeout(() => show("ios"), 4000) : 0;
    return () => { removeEventListener("beforeinstallprompt", bip); removeEventListener("appinstalled", inst); clearTimeout(x); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once, when the page opens
  }, []);
  if (!kind) return null;
  const later = () => { setKind(""); lsSet(IK, Date.now() + 7 * 864e5); };   // ask again in a week
  const install = async () => { const e = evt.current; if (!e) return; e.prompt(); const r = await e.userChoice.catch(() => null); evt.current = null; setKind(""); if (r?.outcome !== "accepted") lsSet(IK, Date.now() + 7 * 864e5); };
  return <Card role="dialog" aria-label={tr("Install the app")} className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-xl p-3 shadow-lg">
    {t.logo ? <img src={t.logo} alt="" className="size-11 rounded-lg object-cover" /> : <span className="flex size-11 items-center justify-center rounded-lg bg-blue-500 text-lg font-semibold text-white">{(m.brand.name.trim()[0] || "·").toUpperCase()}</span>}
    <div className="min-w-0 flex-1"><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{m.brand.name} app</b>
      <small className="text-xs text-gray-500 dark:text-gray-400">{kind === "ios" ? <>{tr("Tap")} <RiShareLine className="inline size-3.5 align-[-2px]" /> {tr("Share, then “Add to Home Screen”")}</> : tr("Install it to order faster")}</small></div>
    {kind === "prompt" && <Button className="h-8" onClick={install}>{tr("Install")}</Button>}
    <Button variant="ghost" type="button" onClick={later} aria-label={tr("Not now")} className="size-8 border-0 p-0 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-900"><RiCloseLine className="size-5" /></Button>
  </Card>;
}

/** back to top: shows once the customer has scrolled down the menu */
export function ToTop({ raised }: { raised: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => { let q = 0; const f = () => { if (!q) q = requestAnimationFrame(() => { q = 0; setOn(scrollY > 700); }); }; addEventListener("scroll", f, { passive: true }); return () => { removeEventListener("scroll", f); cancelAnimationFrame(q); }; }, []);
  if (!on) return null;
  return <Button variant="secondary" type="button" onClick={() => scrollTo({ top: 0, behavior: "smooth" })} aria-label={tr("Back to top")}
    className={"fixed end-4 z-30 size-11 rounded-full border-gray-200 p-0 shadow-md dark:hover:bg-gray-900 " + (raised ? "bottom-24" : "bottom-6")}><RiArrowUpSLine className="size-6" /></Button>;
}
