// The top of the page: cover, order type and account buttons, where the order goes (address or store), the brand card, contact links, banner.
import { RiArrowDownSLine, RiArrowRightSLine, RiChat3Line, RiErrorWarningLine, RiFacebookCircleLine, RiGlobalLine, RiInstagramLine, RiMapPin2Line, RiMegaphoneLine, RiPhoneLine, RiQrScan2Line, RiTiktokLine, RiTimeLine } from "@remixicon/react";
import type { ReactNode } from "react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { cx } from "@/components/tremor/utils";
import { qrBranch } from "../lib/data";
import { addrLine, bcfg, modeOn, modesOn } from "../lib/logic";
import { useOrder } from "../lib/store";
import { MODE_ICON, useOpen } from "./head-lib";

const pill = "inline-flex h-10 items-center gap-2 rounded-full border border-gray-200 bg-white/95 px-3.5 text-sm font-semibold text-gray-900 shadow-xs backdrop-blur dark:border-gray-800 dark:bg-gray-950/90 dark:text-gray-50";
// the same pill drawn by Tremor's Button (secondary), kept looking like the pill when it can't be pressed
const pillBtn = cx(pill, "py-0 disabled:text-gray-900 disabled:shadow-xs dark:disabled:text-gray-50");

function LocBox({ icon, title, sub, onClick }: { icon: ReactNode; title: ReactNode; sub: ReactNode; onClick: () => void }) {
  return (
    <Card asChild className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-950 dark:hover:bg-gray-900"><button type="button" onClick={onClick}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 [&>svg]:size-5">{icon}</span>
      <span className="min-w-0 flex-1"><b className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-50">{title}</b><small className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">{sub}</small></span><RiArrowRightSLine className="size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
    </button></Card>
  );
}

function LocCard({ onScan }: { onScan: () => void }) {
  const o = useOrder(), { m, mode, addr, zone, branchId, tableNo, usd } = o, b = m.branches.find(x => x.id === branchId);
  const open = () => o.setSheet({ k: "loc", view: "main" });
  const out: ReactNode[] = [];
  if (qrBranch) {
    const qb = m.branches.find(x => x.id === qrBranch);
    out.push(<Card key="qr" className="flex items-center gap-3 p-3.5"><span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 [&>svg]:size-5">{MODE_ICON.dinein}</span>
      <span><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">In-Store at {qb?.name || m.brand.name}{qrBranch && tableNo ? ` · Table ${tableNo}` : ""}</b><small className="block text-xs text-gray-500 dark:text-gray-400">Order from your table. We'll bring it to you.</small></span></Card>);
    return <div className="space-y-2">{out}</div>;
  }
  if (mode === "delivery") {
    if (addr && zone) { const zb = m.branches.find(x => x.id === zone.branch_id);
      out.push(<LocBox onClick={open} key="z" icon={<RiMapPin2Line />} title={`Delivered from ${zb?.name || ""}`} sub={(zone.eta ? `About ${zone.eta} min · ` : "") + (+(zone.fee || 0) ? usd(zone.fee) + " delivery" : "Free delivery")} />); }
    else if (addr) {
      out.push(<LocBox onClick={open} key="a" icon={<RiMapPin2Line />} title={addr.label || "Pinned location"} sub={addrLine(addr) || "Pinned location"} />);
      out.push(<div key="w" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-400">
        <RiErrorWarningLine className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="flex-1"><b className="font-semibold">Not delivering here.</b> We don't deliver to {addr.label || "this location"} yet.{modeOn(m, "takeaway") ? " You can order for pickup instead." : ""}</span>
        <Button variant="ghost" type="button" onClick={open} className="h-auto border-0 p-0 font-semibold text-inherit underline underline-offset-2 hover:bg-transparent dark:text-inherit dark:hover:bg-transparent">Change</Button></div>);
    } else out.push(<LocBox onClick={open} key="s" icon={<RiMapPin2Line />} title="Set your delivery location" sub="So we can show the menu and delivery fee for your area" />);
  } else {
    const note = mode === "takeaway" ? "Ready for you to collect" : "Order from your table", ad = b?.settings?.address || bcfg(m, b?.id).address;
    out.push(b ? <LocBox onClick={open} key="b" icon={MODE_ICON[mode]} title={`${mode === "takeaway" ? "Pick up from" : "In-Store at"} ${b.name}`} sub={note + (ad ? " · " + ad : "")} />
      : <LocBox onClick={open} key="b" icon={MODE_ICON[mode]} title={mode === "takeaway" ? "Choose a pickup store" : "Choose a store"} sub="Tap to see the stores near you" />);
  }
  if (mode === "dinein") out.push(tableNo
    ? <Card key="t" className="flex items-center gap-3 p-3.5"><span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 [&>svg]:size-5">{MODE_ICON.dinein}</span>
        <span className="min-w-0 flex-1"><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">Table {tableNo}{branchId ? ` · ${b?.name || ""}` : ""}</b><small className="block text-xs text-gray-500 dark:text-gray-400">We'll bring your order to your table.</small></span>
        <Button variant="ghost" type="button" onClick={onScan} className="h-auto border-0 p-0 text-sm font-semibold text-blue-600 hover:bg-transparent dark:text-blue-400 dark:hover:bg-transparent">Rescan</Button></Card>
    : <Card asChild key="t" className="flex w-full items-center gap-3 rounded-xl border-dashed border-gray-300 px-3.5 py-3 shadow-none hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-950 dark:hover:bg-gray-900"><button type="button" onClick={onScan}>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400"><RiQrScan2Line className="size-5" /></span>
        <b className="text-sm font-semibold text-gray-900 dark:text-gray-50">Scan table QR code</b></button></Card>);
  return <div className="space-y-2">{out}</div>;
}

export function OpenBadge() {
  const { open, hrs } = useOpen();
  return <Badge variant={open ? "success" : "error"} className="gap-1.5">{open && <span className="size-1.5 rounded-full bg-emerald-500" />}{open ? "Open now" : "Closed now"}{hrs && hrs !== "closed today" ? ` · ${hrs}` : ""}</Badge>;
}

export function Head({ onScan }: { onScan: () => void }) {
  const o = useOrder(), { m, mode, user, prof, zone, curBranch } = o, t = m.cfg.theme || {}, hs = t.header || "cover", ms = modesOn(m), cur = ms.find(x => x[0] === mode) || ["dinein", "In-Store"];
  const s = m.cfg.social || {}, url = (v: string, base: string) => (/^https?:\/\//i.test(v) ? v : base + String(v).replace(/^@/, "")), wa = String(s.whatsapp || "").replace(/[^\d]/g, "");
  const b = m.branches.find(x => x.id === curBranch), cs = String(m.cfg.cuisines || "").split(/\s*[,·•|]\s*/).map(x => x.trim()).filter(Boolean);
  const tags = cs.length ? cs : String(m.cfg.tagline || "").split(/\s*[·•|]\s*/).filter(Boolean);
  const link = "relative inline-flex items-center gap-1 after:absolute after:-inset-x-1.5 after:-inset-y-2.5 after:content-[''] text-sm font-medium text-blue-600 hover:underline dark:text-blue-400 [&>svg]:size-4";
  const links: ReactNode[] = [];
  if (mode === "delivery" && zone?.eta) links.push(<span key="eta" className="inline-flex items-center gap-1 text-sm text-gray-600 dark:text-gray-400"><RiTimeLine className="size-4" />~{zone.eta} min</span>);
  if (mode === "takeaway" && b && bcfg(m, b.id).prep) links.push(<span key="prep" className="inline-flex items-center gap-1 text-sm text-gray-600 dark:text-gray-400"><RiTimeLine className="size-4" />Ready in ~{bcfg(m, b.id).prep} min</span>);
  if (s.phone) links.push(<a key="ph" className={link} href={"tel:" + String(s.phone).replace(/[^\d+]/g, "")}><RiPhoneLine />Call</a>);
  if (wa) links.push(<a key="wa" className={link} href={"https://wa.me/" + wa} target="_blank" rel="noopener"><RiChat3Line />WhatsApp</a>);
  if (s.instagram) links.push(<a key="ig" className={link} href={url(s.instagram, "https://instagram.com/")} target="_blank" rel="noopener"><RiInstagramLine />Instagram</a>);
  if (s.facebook) links.push(<a key="fb" className={link} href={url(s.facebook, "https://facebook.com/")} target="_blank" rel="noopener"><RiFacebookCircleLine />Facebook</a>);
  if (s.tiktok) links.push(<a key="tt" className={link} href={url(s.tiktok, "https://tiktok.com/@")} target="_blank" rel="noopener"><RiTiktokLine />TikTok</a>);
  if (s.website) links.push(<a key="web" className={link} href={url(s.website, "https://")} target="_blank" rel="noopener"><RiGlobalLine />Website</a>);

  const typeBtn = qrBranch
    ? <span className={pill}><span className="text-blue-600 dark:text-blue-400 [&>svg]:size-5">{MODE_ICON.dinein}</span>In-Store</span>
    : <Button variant="secondary" type="button" className={cx(pillBtn, "hover:bg-white disabled:opacity-100 dark:hover:bg-gray-900")} disabled={ms.length < 2} onClick={() => o.setSheet({ k: "type" })}>
        <span className="text-blue-600 dark:text-blue-400 [&>svg]:size-5">{MODE_ICON[cur[0]]}</span>{cur[1]}{ms.length > 1 && <RiArrowDownSLine className="size-4 text-gray-500 dark:text-gray-400" aria-hidden="true" />}</Button>;
  const acctBtn = user
    ? <Button variant="secondary" type="button" className={cx(pillBtn, "pl-1.5 hover:bg-white dark:hover:bg-gray-900")} onClick={() => o.setSheet({ k: "umenu" })} aria-label="Your account">
        <span className="flex size-7 items-center justify-center rounded-full bg-blue-500 text-xs font-semibold text-white">{o.inits()}</span><span className="max-w-28 truncate">{prof?.first_name || "Account"}</span></Button>
    : <Button variant="secondary" type="button" className={cx(pillBtn, "hover:bg-white dark:hover:bg-gray-900")} onClick={() => o.openAuth()}>Log in / Sign up</Button>;
  const cover = hs === "cover" && t.cover;

  return (
    <header>
      <div className={cx("relative", hs === "minimal" ? "" : "bg-blue-500", hs === "solid" && "h-28 sm:h-36", hs === "cover" && !cover && "h-28 sm:h-36")}>
        {cover && <img src={t.cover} alt="" className="block max-h-52 w-full object-cover sm:max-h-[22rem]" />}
        <div className={cx("mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 pt-4", hs === "minimal" ? "relative" : "absolute inset-x-0 top-0")}>{typeBtn}{acctBtn}</div>
      </div>
      <div className={cx("relative mx-auto max-w-2xl px-4", hs === "minimal" ? "mt-4" : "-mt-10 sm:-mt-12")}>
        <Card className="flex items-center gap-3 p-3.5 sm:gap-4 sm:p-4">
          {t.logo ? <img src={t.logo} alt={m.brand.name} className="size-14 shrink-0 rounded-full object-cover sm:size-16 ring-1 ring-gray-200 dark:ring-gray-800" />
            : <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-blue-500 text-xl sm:size-16 sm:text-2xl font-semibold text-white">{m.brand.name.trim()[0]?.toUpperCase() || "·"}</span>}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold sm:text-xl text-gray-900 dark:text-gray-50">{m.brand.name}</h1>
            {tags.length > 0 && <p className="mt-0.5 truncate text-sm text-gray-500 dark:text-gray-400">{tags.join(" · ")}</p>}
            {links.length > 0 && <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">{links}</div>}
          </div>
        </Card>
        {m.cfg.banner && <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-blue-50 px-4 py-3 text-sm font-medium text-blue-800 dark:bg-blue-500/10 dark:text-blue-300"><RiMegaphoneLine className="size-5 shrink-0" aria-hidden="true" /><span>{m.cfg.banner}</span></div>}
        <div className="mt-3"><LocCard onScan={onScan} /></div>
        {curBranch && <div className="mt-2"><OpenBadge /></div>}
      </div>
    </header>
  );
}
