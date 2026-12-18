// Web ordering (Sales channels → Web ordering settings): each brand's ordering page, settings "online_<brand>" and the brand's web
// address (brands.slug), with Storefront / Appearance / Checkout / Stores tabs and the live preview of the ordering page
// (order-app.html, which listens for "skwyd-web-cfg" messages). Same settings and checks as the previous back office
// (skwyd/pages/WebOrdering.tsx); drawn with the Dashboard template's parts.
import { Section } from "./Catalog";
import { Info } from "../ui/Info";
import { useEffect, useRef, useState } from "react";
import { RiExternalLinkLine, RiFileCopyLine } from "@remixicon/react";
import { put, useCol, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { coSet, sym } from "@/lib/util";
import { t12 } from "@/skwyd/pages/em";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { RadioCardGroup, RadioCardGroupIndicator, RadioCardItem } from "@/portal/dashboard/src/components/RadioCard";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { Block, None } from "../ui/Sections";
import { Photo } from "../ui/Photo";

const live = (r: Row) => !r.deleted;
const ENVP = "dev.";   // links stay on the dev addresses until the live system launches
const ORDER_HOST = "https://" + ENVP + "order.skwydhub.com/";
const RESERVED = new Set(["order", "hub", "admin", "portal", "api", "www", "app", "help", "login", "signup", "pos", "skwyd", "skwydhub"]);
const SLUG_OK = /^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])?$/;
const PRE: [string, string, string][] = [["Royal", "#007AFF", "light"], ["Wok red", "#d62828", "light"], ["Ember", "#f26b1d", "warm"], ["Golden", "#e8a317", "warm"], ["Forest", "#1f7a4d", "light"], ["Ocean", "#0e6ba8", "light"], ["Rose", "#e0457b", "light"], ["Charcoal", "#23222b", "light"], ["Midnight", "#f4b400", "dark"], ["Neon", "#007AFF", "dark"]];
const guess = (n: string) => String(n || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const clone = (x: any) => JSON.parse(JSON.stringify(x || {}));
const slugSays = (v: string, cur?: string): [string, boolean | null] => v && v === cur ? [`${ENVP}order.skwydhub.com/${v} is your current address.`, true]
  : !SLUG_OK.test(v) ? ["Use 3 to 40 letters, numbers or dashes (no spaces).", false] : RESERVED.has(v) ? [`/${v} is not available. Choose another one.`, false] : ["Checking…", null];

/** a switch row */
function Tg({ on, set, l, note }: { on: boolean; set: (v: boolean) => void; l: string; note?: string }) {
  return (
    <Label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">{l}</span>{note && <span className="text-xs font-normal text-gray-500">{note}</span>}</span>
      <Switch checked={on} onCheckedChange={v => set(!!v)} /></Label>);
}
/** pick one of a few */
function Pick({ value, set, opts, label }: { value: string; set: (v: string) => void; opts: [string, string, string?][]; label: string }) {
  return (
    <RadioCardGroup value={value} onValueChange={set} aria-label={label} className="grid-cols-2 sm:grid-cols-4">
      {opts.map(([v, t, s]) => <RadioCardItem key={v} value={v} className="flex items-start gap-3 py-3"><RadioCardGroupIndicator className="mt-0.5" />
        <span><span className="block text-sm font-medium">{t}</span>{s && <span className="block text-xs text-gray-500">{s}</span>}</span></RadioCardItem>)}
    </RadioCardGroup>);
}
function Fld({ l, children }: { l: string; children: React.ReactNode }) { return <div className="space-y-2"><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">{l}</span>{children}</div>; }

export default function WebOrdering() {
  const brands = useCol("brands"), branches = useCol("branches"), sets = useCol("settings"), zones = useCol("zones");
  const [brand, setBrand] = useState(""), [tab, setTab] = useState("store"), [dev, setDev] = useState("phone");
  const [c, setC] = useState<any>(null), [slug, setSlug] = useState(""), [slugMsg, setSlugMsg] = useState<[string, boolean | null]>(["", null]), [busy, setBusy] = useState(false), [msg, setMsg] = useState<[string, boolean] | null>(null);
  const frame = useRef<HTMLIFrameElement>(null), slugN = useRef(0);
  const bl = (brands || []).filter(b => live(b) && b.active !== false), bid = bl.some(b => b.id === brand) ? brand : bl[0]?.id || "", br = bl.find(b => b.id === bid);
  // the brand's saved settings, loaded once (and again when the brand changes)
  const brandKey = JSON.stringify([bid, !!sets]), [brandSeen, setBrandSeen] = useState<string | null>(null);
  if (brandKey !== brandSeen) { setBrandSeen(brandKey); if (sets && bid) { setC(clone(sets.find(x => x.id === "online_" + bid) || {})); setSlug(br?.slug || guess(br?.name)); setSlugMsg(["", null]); setMsg(null); } }
  // the live preview applies the draft
  const send = () => { if (c) frame.current?.contentWindow?.postMessage({ type: "skwyd-web-cfg", cfg: c }, location.origin); };
  useEffect(() => { const t = setTimeout(send, 120); return () => clearTimeout(t); }); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === "skwyd-web-ready") send(); }; addEventListener("message", f); return () => removeEventListener("message", f); });
  // the web address is checked as it's typed (free across every business)
  const slugKey = JSON.stringify([slug, bid]), [slugSeen, setSlugSeen] = useState<string | null>(null);
  if (slugKey !== slugSeen) { setSlugSeen(slugKey); if (bid) setSlugMsg(slugSays(slug.trim().toLowerCase(), br?.slug)); }
  useEffect(() => {
    const v = slug.trim().toLowerCase(); if (!bid || slugSays(v, br?.slug)[0] !== "Checking…") return;
    const my = ++slugN.current;
    const t = setTimeout(async () => { const { data, error } = await sb.rpc("skwyd_slug_free", { p_slug: v, p_brand: bid }); if (my !== slugN.current) return;
      setSlugMsg(error ? ["Couldn't check the address right now.", null] : data ? [`${ENVP}order.skwydhub.com/${v} is available.`, true] : [`/${v} is already taken. Try another one, e.g. /${v}-online.`, false]); }, 300);
    return () => clearTimeout(t);
  }, [slug, bid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!brands || !branches || !sets || !zones) return <p className="text-sm text-gray-500">Loading…</p>;
  const head = <div><h2 className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-50">Ordering page<Info text={"Each brand has its own ordering page, with its own look, checkout and store settings. Its menu is the Web Ordering channel's menu."} /></h2></div>;
  if (!bid) return <>{head}<div className="mt-6"><None t="Each brand has its own ordering page. Create a brand under Settings → Brands first." /></div></>;
  if (!c) return null;
  const up = (path: string, v: any) => setC((o: any) => { const n = clone(o), ks = path.split("."); let x = n; ks.slice(0, -1).forEach(k => { x = x[k] ||= {}; }); x[ks[ks.length - 1]] = v; return n; });
  const th = c.theme || {}, co = c.checkout || {}, sh = c.show || {}, md = c.modes || {}, bc = c.branches || {};
  const link = br?.slug ? ORDER_HOST + br.slug : "", acc = th.accent || "#007AFF", cur2 = coSet().currency2;
  async function save() {
    const sl = slug.trim().toLowerCase(); setMsg(null);
    if (sl !== (br?.slug || "")) {
      if (!SLUG_OK.test(sl)) return setMsg(["The web address must be 3 to 40 letters, numbers or dashes.", false]);
      if (RESERVED.has(sl)) return setMsg(["That web address is not available. Choose another one.", false]);
    }
    setBusy(true);
    try {
      if (sl !== (br?.slug || "")) {
        const fr = await sb.rpc("skwyd_slug_free", { p_slug: sl, p_brand: bid }); if (fr.error) return setMsg(["Couldn't check the web address. Try again.", false]); if (fr.data === false) return setMsg(["That web address is already taken. Choose another one.", false]);
        try { await put("brands", bid, { slug: sl }); } catch (e: any) { return setMsg([/duplicate|unique/i.test(e?.message || "") ? "That web address is already taken. Choose another one." : "Couldn't save the web address.", false]); }
      }
      // only what this page edits: the document is merged in the database, so other keys saved meanwhile stay
      const data = { enabled: !!c.enabled, lang: c.lang === "ar" ? "ar" : "en", social: c.social || {}, branches: bc, show: { search: sh.search !== false, desc: sh.desc !== false, soldOut: sh.soldOut !== false, cur2: sh.cur2 === true, branches: false }, gmapsKey: coSet().gmapsKey || "",
        theme: { accent: /^#[\da-f]{6}$/i.test(acc) ? acc : "#007AFF", bg: th.bg || "light", font: "plex", radius: th.radius || "round", header: th.header || "cover", layout: th.layout && th.layout !== "compact" ? th.layout : "grid", logo: th.logo || "", cover: th.cover || "" },
        modes: { delivery: md.delivery !== false, takeaway: md.takeaway !== false, dinein: md.dinein !== false },
        checkout: { schedule: !!co.schedule, scheduleDays: co.scheduleDays ?? 3, slot: co.slot || 30, pay: { cash: (co.pay || {}).cash !== false, card: !!(co.pay || {}).card }, email: co.email === "optional" || co.email === "required" ? "optional" : "off", notes: co.notes !== false, whatsapp: !!co.whatsapp, terms: co.terms || "" } };
      try { await put("settings", "online_" + bid, data); setMsg(["Web ordering saved.", true]); } catch { setMsg(["Couldn't save the settings.", false]); }
    } finally { setBusy(false); }
  }
  const inp = (path: string, l: string, ph?: string, type?: string) => { const v = path.split(".").reduce((o: any, k) => o?.[k], c); return <Fld l={l}><Input type={type} placeholder={ph} value={v ?? ""} onChange={e => up(path, e.target.value)} /></Fld>; };
  const stores = branches.filter(b => live(b) && b.active !== false && b.brandId === bid);
  const bset = (id: string, k: string, v: any) => up("branches", { ...bc, [id]: { ...(bc[id] || {}), [k]: v } });
  const pw = dev === "desk" ? 1440 : dev === "tab" ? 820 : 390, ph = dev === "desk" ? 900 : dev === "tab" ? 1180 : 780;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">{head}<Button isLoading={busy} onClick={() => { void save(); }}>Save</Button></div>
      {msg && <p role="status" className={cx("mt-3 text-sm", msg[1] ? "text-emerald-600 dark:text-emerald-500" : "text-red-600 dark:text-red-500")}>{msg[0]}</p>}
      {bl.length > 1 && <Tabs value={bid} onValueChange={b => { setBrand(b); setC(null); }} className="mt-6"><TabsList>{bl.map(b => <TabsTrigger key={b.id} value={b.id}>{String(b.name)}{(sets.find(x => x.id === "online_" + b.id) as any)?.enabled ? " · Live" : ""}</TabsTrigger>)}</TabsList></Tabs>}
      <div className="mt-6 grid grid-cols-1 gap-8 2xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="min-w-0">
          <Tabs value={tab} onValueChange={setTab}><TabsList>{[["store", "Storefront"], ["look", "Appearance"], ["checkout", "Checkout"], ["branches", "Stores"]].map(([k, t]) => <TabsTrigger key={k} value={k}>{t}</TabsTrigger>)}</TabsList></Tabs>
          <div className="mt-8 space-y-10">
            {tab === "store" && <>
              <Block title={String(br?.name || "")} desc="Turn the page on to take web orders, and choose its address." act={<Badge variant={c.enabled ? "success" : "neutral"}>{c.enabled ? "Live" : "Off"}</Badge>}>
                <Tg on={!!c.enabled} set={v => up("enabled", v)} l="Accept web orders" note="Turn off to show a “closed” page." />
                <Fld l="Web address">
                  <div className="flex items-center gap-2"><span className="hidden text-sm text-gray-500 sm:inline">{ORDER_HOST.replace(/^https:\/\//, "")}</span>
                    <Input aria-label="Web address" value={slug} autoComplete="off" spellCheck={false} maxLength={40} onChange={e => setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""))} className="flex-1" />
                    {link && <><Button variant="secondary" className="p-2" aria-label="Copy the link" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setMsg(["Link copied.", true]), () => setMsg(["Couldn't copy the link.", false])); }}><RiFileCopyLine className="size-4" aria-hidden="true" /></Button>
                      <Button asChild variant="secondary" className="p-2" aria-label="Open the ordering page"><a href={link} target="_blank" rel="noopener"><RiExternalLinkLine className="size-4" aria-hidden="true" /></a></Button></>}</div>
                  <p className={cx("text-xs", slugMsg[1] === true ? "text-emerald-600 dark:text-emerald-500" : slugMsg[1] === false ? "text-red-600 dark:text-red-500" : "text-gray-500")}>{slugMsg[0]}</p>
                </Fld>
              </Block>
              <Block title="Contact & social" desc="Shown as buttons under the brand name.">
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{inp("social.phone", "Phone", "+961 …", "tel")}{inp("social.whatsapp", "WhatsApp number", "+961 …", "tel")}
                  {inp("social.instagram", "Instagram", "@thewok")}{inp("social.facebook", "Facebook", "page name or link")}{inp("social.tiktok", "TikTok", "@thewok")}{inp("social.website", "Website", "thewok.com")}</div>
              </Block>
              <Block title="Menu display" desc="What customers see on the menu.">
                <div className="divide-y divide-gray-200 dark:divide-gray-800">
                  <Tg on={sh.search !== false} set={v => up("show.search", v)} l="Search bar" note="Customers can search the menu." />
                  <Tg on={sh.desc !== false} set={v => up("show.desc", v)} l="Item descriptions" note="Show the description under each item." />
                  <Tg on={sh.soldOut !== false} set={v => up("show.soldOut", v)} l="Show sold-out items" note="Off hides items marked out of stock." />
                  <Tg on={sh.cur2 === true} set={v => up("show.cur2", v)} l="Show the secondary currency" note={cur2 ? `Each price in ${cur2} too, under the main price.` : "Set a secondary currency under Settings → General first."} />
                </div>
              </Block>
            </>}
            {tab === "look" && <>
              <Block title="Theme" desc="Pick a preset, then fine-tune the color.">
                <div className="flex flex-wrap gap-2">{PRE.map(([n, a, b]) => { const on = a.toLowerCase() === acc.toLowerCase() && (th.bg || "light") === b; return (
                  <button key={n} type="button" aria-pressed={on} onClick={() => up("theme", { ...th, accent: a, bg: b })} className={cx("flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm", on ? "border-blue-500 text-blue-600 dark:border-blue-500 dark:text-blue-400" : "border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-900")}>
                    <span className={cx("size-4 rounded-full ring-2", b === "dark" ? "ring-gray-700" : b === "warm" ? "ring-amber-100" : "ring-gray-100")} style={{ background: a }} />{n}</button>); })}</div>
                <div className="mt-5 max-w-sm"><Fld l="Brand color"><div className="flex gap-3"><Input type="color" aria-label="Brand color" value={/^#[\da-f]{6}$/i.test(acc) ? acc : "#007AFF"} onChange={e => up("theme.accent", e.target.value)} className="w-14 shrink-0 [&_input]:h-9 [&_input]:cursor-pointer [&_input]:p-1" />
                  <Input maxLength={7} spellCheck={false} value={acc} onChange={e => up("theme.accent", e.target.value)} className="flex-1" /></div></Fld></div>
                <div className="mt-5 space-y-5"><Fld l="Background"><Pick label="Background" value={th.bg || "light"} set={v => up("theme.bg", v)} opts={[["light", "Light"], ["warm", "Warm"], ["dark", "Dark"], ["auto", "Same as device"]]} /></Fld>
                  <Fld l="Corners"><Pick label="Corners" value={th.radius || "round"} set={v => up("theme.radius", v)} opts={[["round", "Rounded"], ["soft", "Soft"], ["sharp", "Sharp"]]} /></Fld></div>
              </Block>
              <Block title="Header" desc="The top of the page.">
                <Pick label="Header style" value={th.header === "minimal" ? "minimal" : "cover"} set={v => up("theme.header", v)} opts={[["cover", "Cover photo", "Photo or brand gradient"], ["minimal", "Minimal", "No banner"]]} />
                <div className="mt-5 space-y-5"><Fld l="Logo"><Photo value={th.logo || ""} onChange={v => up("theme.logo", v)} hint="Square works best." /></Fld>
                  <Fld l="Cover photo"><Photo wide value={th.cover || ""} onChange={v => up("theme.cover", v)} hint="Wide photo, e.g. 1600 × 600." /></Fld></div>
              </Block>
              <Block title="Language" desc="What customers see first. They can switch at the top of the page."><Pick label="Language" value={c.lang === "ar" ? "ar" : "en"} set={v => up("lang", v)} opts={[["en", "English"], ["ar", "Arabic", "Right to left"]]} /></Block>
              <Block title="Menu layout" desc="How items are shown."><Pick label="Menu layout" value={th.layout && th.layout !== "compact" ? th.layout : "grid"} set={v => up("theme.layout", v)} opts={[["grid", "Grid", "Big photos in cards"], ["list", "List", "Text with a photo on the side"]]} /></Block>
            </>}
            {tab === "checkout" && <>
              <Block title="Order types" desc="For the whole page. Each store can turn them off under Stores.">
                <div className="divide-y divide-gray-200 dark:divide-gray-800">{[["delivery", "Delivery"], ["takeaway", "Pickup"], ["dinein", "In store (table QR)"]].map(([k, t]) => <Tg key={k} on={md[k] !== false} set={v => up("modes." + k, v)} l={t} />)}</div></Block>
              <Block title="Scheduling" desc="Ordering ahead.">
                <Tg on={!!co.schedule} set={v => up("checkout.schedule", v)} l="Let customers order ahead" note="They can pick a later time, even while the store is closed." />
                <div className="mt-2 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <Fld l="Days ahead"><Select value={String(co.scheduleDays ?? 3)} onValueChange={v => up("checkout.scheduleDays", +v)}><SelectTrigger aria-label="Days ahead"><SelectValue /></SelectTrigger>
                    <SelectContent>{[0, 1, 2, 3, 5, 7, 14].map(n => <SelectItem key={n} value={String(n)}>{n ? n + (n > 1 ? " days" : " day") : "Today only"}</SelectItem>)}</SelectContent></Select></Fld>
                  <Fld l="Time slots every"><Select value={String(co.slot || 30)} onValueChange={v => up("checkout.slot", +v)}><SelectTrigger aria-label="Time slots"><SelectValue /></SelectTrigger>
                    <SelectContent>{[15, 30, 60].map(n => <SelectItem key={n} value={String(n)}>{n} min</SelectItem>)}</SelectContent></Select></Fld></div>
              </Block>
              <Block title="Payment" desc="Paid when the order is handed over.">
                <div className="divide-y divide-gray-200 dark:divide-gray-800"><Tg on={(co.pay || {}).cash !== false} set={v => up("checkout.pay.cash", v)} l="Cash" note="On delivery or at the counter." />
                  <Tg on={!!(co.pay || {}).card} set={v => up("checkout.pay.card", v)} l="Card" note="Card machine on delivery or at the counter." /></div></Block>
              <Block title="Customer details" desc="What checkout asks for.">
                <Fld l="Ask for email"><Pick label="Ask for email" value={co.email === "optional" || co.email === "required" ? "optional" : "off"} set={v => up("checkout.email", v)} opts={[["off", "Don't ask"], ["optional", "Optional"]]} /></Fld>
                <div className="mt-2 divide-y divide-gray-200 dark:divide-gray-800"><Tg on={co.notes !== false} set={v => up("checkout.notes", v)} l="Notes for the kitchen" note="A free-text box on checkout." />
                  <Tg on={!!co.whatsapp} set={v => up("checkout.whatsapp", v)} l="“Send on WhatsApp” button" note="After ordering, customers can send the order to the store's WhatsApp." /></div>
                <div className="mt-3">{inp("checkout.terms", "Checkout message", "e.g. Orders over USD 100 need a call to confirm")}</div>
              </Block>
            </>}
            {tab === "branches" && (!stores.length ? <None t="This brand has no stores yet. Add them under Settings → Stores." /> : stores.map(b => { const x = bc[b.id] || {}, z = zones.filter(zz => live(zz) && zz.branchId === b.id && zz.active !== false).length;
              const bv = (k: string, l: string, p: string, type?: string) => <Fld l={l}><Input type={type} min={type === "number" ? 0 : undefined} placeholder={p} value={x[k] ?? ""} onChange={e => { const t = e.target.value; bset(b.id, k, t === "" ? null : type === "number" ? +t : t); }} /></Fld>;
              const qr = (n: number) => (br?.slug ? ORDER_HOST + br.slug + "?" : "../order-app.html?brand=" + encodeURIComponent(bid) + "&") + "branch=" + encodeURIComponent(b.id) + "&table=" + n;
              return (
                <Card key={b.id}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div><h3 className="font-semibold text-gray-900 dark:text-gray-50">{b.name}</h3>
                      <p className="text-sm text-gray-500">{b.open || b.close ? t12(b.open) + " – " + t12(b.close) : "Hours under Settings → Stores"} · {z} delivery zone{z === 1 ? "" : "s"}</p></div>
                    <Label className="flex cursor-pointer items-center gap-3">{x.paused ? "Paused" : "Taking orders"}<Switch checked={!x.paused} onCheckedChange={v => bset(b.id, "paused", !v)} /></Label>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-4">{[["delivery", "Delivery"], ["takeaway", "Pickup"], ["dinein", "In store"]].map(([k, t]) =>
                    <Label key={k} className="flex cursor-pointer items-center gap-2"><Switch checked={x[k] !== false} onCheckedChange={v => bset(b.id, k, !!v)} />{t}</Label>)}</div>
                  <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {bv("prep", "Pickup ready in (min)", "20", "number")}{bv("minPickup", `Pickup minimum (${sym()})`, "0", "number")}{bv("phone", "Store phone", "+961 …", "tel")}
                    {bv("whatsapp", "Store WhatsApp", "+961 …", "tel")}{bv("address", "Address", "Street, area")}{bv("note", "Message to customers", "e.g. Parking available")}</div>
                  <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="sm:w-36"><Fld l="Tables for QR"><Input type="number" min={0} value={x.tables ?? ""} onChange={e => bset(b.id, "tables", e.target.value === "" ? null : +e.target.value)} /></Fld></div>
                    <div className="flex flex-1 flex-wrap gap-2 pb-2">{x.tables ? Array.from({ length: Math.min(+x.tables, 40) }, (_, i) => <a key={i} href={qr(i + 1)} target="_blank" rel="noopener" className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-500">T{i + 1}</a>)
                      : <span className="text-sm text-gray-500">Set the number of tables to get a QR link for each.</span>}</div>
                  </div>
                </Card>); }))}
          </div>
        </div>
        <Card className="h-fit min-w-0 p-4 2xl:sticky 2xl:top-7">
          <div className="mb-3 flex items-center justify-between gap-2"><span className="text-sm font-medium text-gray-900 dark:text-gray-50">Live preview</span>
            <Tabs value={dev} onValueChange={setDev}><TabsList variant="solid">{[["phone", "Phone"], ["tab", "Tablet"], ["desk", "Desktop"]].map(([k, t]) => <TabsTrigger key={k} value={k}>{t}</TabsTrigger>)}</TabsList></Tabs></div>
          <Preview w={pw} h={ph}><iframe ref={frame} title="Ordering page preview" src={"../order-app.html?brand=" + encodeURIComponent(bid) + "&preview=1"} onLoad={send} className="size-full border-0" /></Preview>
          <p className="mt-2 text-center text-xs text-gray-500">Changes show here before you save.</p>
        </Card>
      </div>
    </>
  );
}

/** the page at the real device width, scaled down to fit the panel */
function Preview({ w, h, children }: { w: number; h: number; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [sc, setSc] = useState(1);
  useEffect(() => { const el = box.current; if (!el) return; const f = () => setSc(Math.min(1, el.clientWidth / w)); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, [w]);
  return <div ref={box} className="overflow-hidden rounded-md border border-gray-200 bg-gray-50 dark:border-gray-800" style={{ height: h * sc }}>
    <div style={{ width: w, height: h, transform: `scale(${sc})`, transformOrigin: "0 0" }}>{children}</div></div>;
}

// Web ordering section: the ordering page, and the delivery zones it delivers to (moved here from Settings)
export const WebOrderingLayout = () => <Section title="Web ordering" tabs={[["/web-ordering", "Ordering page"], ["/web-ordering/zones", "Delivery zones"]]} />;
