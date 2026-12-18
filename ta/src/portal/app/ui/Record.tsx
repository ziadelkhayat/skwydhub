// A record page laid out as "photo on top, sections as tabs": a card with the photo, name, a ⋮ menu and up to three
// numbers, then line tabs, one section at a time. The open tab is kept in the address (?tab=), so a refresh stays on it.
// Blocks inside a tab show without their left title column (record-lib FlatCtx).
// Looks to compare (?look= in the address, from Tremor's templates): "" every section in its own card, one under the
// other (default), "tabs" the card with sections as tabs, "planner" (Planner: flat header,
// metric indicators, full-width tab navigation), "cover" (Overview: wide photo, one divided stats card, pill tabs),
// "side" (Dashboard settings: sections as a list on the left on a computer).
import { Fragment, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { RiArrowLeftLine, RiImageLine, RiMore2Line, RiPencilLine } from "@remixicon/react";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/portal/dashboard/src/components/Dropdown";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { TabNavigation, TabNavigationLink } from "@/portal/dashboard/src/components/TabNavigation";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { FlatCtx, InfoSlot } from "./record-lib";

export type MenuItem = { label: string; onSelect: () => void; danger?: boolean } | false | null | undefined;
export type Tab = { key: string; label: string; n?: number; node: React.ReactNode; /** a button on the card's title row (e.g. Add option) */ act?: React.ReactNode } | false | null | undefined;

export function RecordHead({ back, backLabel, image, noImage, title, deleted, sub, actions: acts, onEdit, menu, stats }: {
  back: string; backLabel: string; image?: string; noImage?: boolean; title: string; deleted?: boolean; sub?: string;
  actions?: React.ReactNode; onEdit?: () => void; menu?: MenuItem[]; stats?: [string, React.ReactNode][] }) {
  const actions = (acts || onEdit) ? <>{onEdit && <Button variant="secondary" className="gap-1.5" onClick={onEdit}><RiPencilLine className="-ml-0.5 size-4" aria-hidden="true" />Edit</Button>}{acts}</> : null;
  const items = (menu || []).filter(Boolean) as Exclude<MenuItem, false | null | undefined>[], [sp] = useSearchParams(), look = sp.get("look") || "";
  const backLink = <Link to={back} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />{backLabel}</Link>;
  const menuEl = items.length > 0 && <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant={look === "planner" ? "secondary" : "ghost"} aria-label="More" className="shrink-0 p-2"><RiMore2Line className="size-5" aria-hidden="true" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-44">{items.map(m => <DropdownMenuItem key={m.label} onSelect={m.onSelect} className={cx(m.danger && "text-red-600 dark:text-red-500")}>{m.label}</DropdownMenuItem>)}</DropdownMenuContent>
  </DropdownMenu>;
  const titleEl = <div className="flex flex-wrap items-center gap-2"><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{title}</h1>{deleted && <Badge variant="error">Deleted</Badge>}</div>;
  if (look === "planner") return (
    <>
      {backLink}
      <div className="mt-4 flex items-start gap-4">
        {!noImage && (image ? <img src={image} alt="" className="size-12 shrink-0 rounded-md object-cover" /> : <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-400 dark:bg-gray-800" aria-hidden="true"><RiImageLine className="size-5" /></span>)}
        <div className="min-w-0 flex-1">{titleEl}{sub && <p className="mt-0.5 text-sm text-gray-500">{sub}</p>}</div>
        {actions && <div className="hidden gap-2 sm:flex">{actions}</div>}{menuEl}
      </div>
      {stats && stats.length > 0 && <dl className="mt-6 grid grid-cols-3 gap-4 sm:gap-10">{stats.map(([l, v], i) => <div key={l}>
        <dt className="text-sm text-gray-500">{l}</dt>
        <dd className="mt-1.5 flex items-center gap-2"><span className="flex gap-0.5" aria-hidden="true">{[0, 1, 2].map(k => <span key={k} className={cx("h-3.5 w-1 rounded-xs", k <= i ? ["bg-indigo-500", "bg-emerald-500", "bg-orange-500"][i % 3] : "bg-gray-300 dark:bg-gray-800")} />)}</span>
          <span className="text-sm font-semibold tabular-nums text-gray-900 sm:text-lg dark:text-gray-50">{v}</span></dd></div>)}</dl>}
    </>);
  if (look === "cover") return (
    <>
      {backLink}
      {!noImage && <div className="mt-3 overflow-hidden rounded-lg">{image ? <img src={image} alt="" className="h-40 w-full object-cover sm:h-56" />
        : <div className="flex h-32 w-full items-center justify-center bg-gray-100 text-gray-400 sm:h-44 dark:bg-gray-800" aria-hidden="true"><RiImageLine className="size-8" /></div>}</div>}
      <div className="mt-4 flex items-start justify-between gap-4"><div className="min-w-0">{titleEl}{sub && <p className="mt-0.5 text-sm text-gray-500">{sub}</p>}</div>{menuEl}</div>
      {actions && <div className="mt-3 flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
      {stats && stats.length > 0 && <Card className="mt-5 p-0"><dl className="grid grid-cols-3 divide-x divide-gray-200 dark:divide-gray-800">{stats.map(([l, v]) => <div key={l} className="min-w-0 px-3 py-3 sm:px-5 sm:py-4">
        <dt className="truncate text-xs text-gray-500 sm:text-sm">{l}</dt><dd className="mt-1 break-words text-sm font-semibold tabular-nums text-gray-900 sm:text-2xl dark:text-gray-50">{v}</dd></div>)}</dl></Card>}
    </>);
  if (look === "side") return (
    <>
      {backLink}
      <div className="mt-4 flex items-center gap-4 border-b border-gray-200 pb-6 dark:border-gray-800">
        {!noImage && (image ? <img src={image} alt="" className="size-14 shrink-0 rounded-full object-cover" /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-gray-800" aria-hidden="true"><RiImageLine className="size-5" /></span>)}
        <div className="min-w-0 flex-1">{titleEl}
          {stats && <div className="mt-1.5 flex flex-wrap gap-1.5">{sub && <span className="text-sm text-gray-500">{sub}</span>}{stats.map(([l, v]) => <Badge key={l} variant="neutral">{l}: {v}</Badge>)}</div>}</div>
        {actions && <div className="hidden gap-2 sm:flex">{actions}</div>}{menuEl}
      </div>
    </>);
  return (
    <>
      <Link to={back} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />{backLabel}</Link>
      <Card className="mt-3 p-0">
        <div className="flex items-center gap-4 p-4 sm:p-5">
          {!noImage && (image ? <img src={image} alt="" className="size-16 shrink-0 rounded-lg object-cover ring-1 ring-gray-200 sm:size-20 dark:ring-gray-800" />
            : <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-400 sm:size-20 dark:bg-gray-800" aria-hidden="true"><RiImageLine className="size-6" /></span>)}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h1 className="truncate text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{title}</h1>{deleted && <Badge variant="error">Deleted</Badge>}</div>
            {sub && <p className="mt-0.5 truncate text-sm text-gray-500">{sub}</p>}
          </div>
          {actions && <div className="hidden shrink-0 gap-2 sm:flex">{actions}</div>}
          {items.length > 0 && <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" aria-label="More" className="shrink-0 p-2"><RiMore2Line className="size-5" aria-hidden="true" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">{items.map(m => <DropdownMenuItem key={m.label} onSelect={m.onSelect} className={cx(m.danger && "text-red-600 dark:text-red-500")}>{m.label}</DropdownMenuItem>)}</DropdownMenuContent>
          </DropdownMenu>}
        </div>
        {actions && <div className="flex gap-2 px-4 pb-4 sm:hidden [&>*]:flex-1">{actions}</div>}
        {stats && stats.length > 0 && <dl className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2 border-t border-gray-200 p-3 sm:gap-3 sm:p-4 dark:border-gray-800">
          {stats.map(([l, v]) => <div key={l} className="min-w-0 rounded-md bg-gray-50 px-3 py-2 dark:bg-gray-900"><dt className="truncate text-xs text-gray-500">{l}</dt><dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-gray-900 sm:text-lg dark:text-gray-50">{v}</dd></div>)}</dl>}
      </Card>
    </>);
}

export function RecordTabs({ tabs }: { tabs: Tab[] }) {
  const list = tabs.filter(Boolean) as Exclude<Tab, false | null | undefined>[], [sp, setSp] = useSearchParams();
  const cur = list.find(t => t.key === sp.get("tab")) || list[0];
  if (!cur) return null;
  const look = sp.get("look") || "", go = (k: string) => setSp(p => { const n = new URLSearchParams(p); n.set("tab", k); return n; }, { replace: true });
  const body = <FlatCtx.Provider value={cur.label}><div className="space-y-10"><Fragment key={cur.key}>{cur.node}</Fragment></div></FlatCtx.Provider>;
  const lbl = (t: typeof cur) => t.label + (t.n != null ? ` (${t.n})` : "");
  if (!look) return (
    <div className="mt-6 space-y-6">{list.map(t => (
      <RecordCard key={t.key} label={t.key === "more" ? "More details" : t.label} n={t.n} act={t.act} flat={t.key === "more" ? "" : t.label}>{t.node}</RecordCard>))}
    </div>);
  if (look === "planner") return (
    <div className="mt-8">
      {list.length > 1 && <TabNavigation className="gap-x-4 overflow-x-auto">{list.map(t => <TabNavigationLink key={t.key} asChild active={t.key === cur.key}>
        <button type="button" className="whitespace-nowrap" onClick={() => go(t.key)}>{lbl(t)}</button></TabNavigationLink>)}</TabNavigation>}
      <div className="mt-6">{body}</div>
    </div>);
  if (look === "cover") return (
    <div className="mt-6">
      {list.length > 1 && <Tabs value={cur.key} onValueChange={go}><TabsList variant="solid" className="w-full overflow-x-auto sm:w-fit">{list.map(t => <TabsTrigger key={t.key} value={t.key} className="flex-1 whitespace-nowrap sm:flex-none">{lbl(t)}</TabsTrigger>)}</TabsList></Tabs>}
      <div className="mt-6">{body}</div>
    </div>);
  if (look === "side") return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      {list.length > 1 && <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Sections">{list.map(t => <button key={t.key} type="button" onClick={() => go(t.key)}
        className={cx("flex shrink-0 items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm font-medium", t.key === cur.key ? "bg-gray-100 text-gray-900 dark:bg-gray-900 dark:text-gray-50" : "text-gray-600 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-900")}>
        {t.label}{t.n != null && <span className="rounded bg-white px-1.5 text-xs tabular-nums text-gray-500 ring-1 ring-gray-200 dark:bg-gray-950 dark:ring-gray-800">{t.n}</span>}</button>)}</nav>}
      <div>{body}</div>
    </div>);
  return (
    <div className="mt-6">
      {list.length > 1 && <Tabs value={cur.key} onValueChange={k => setSp(p => { const n = new URLSearchParams(p); n.set("tab", k); return n; }, { replace: true })}>
        <TabsList variant="line" className="overflow-x-auto">{list.map(t => <TabsTrigger key={t.key} value={t.key} className="whitespace-nowrap">{t.label}{t.n != null ? ` (${t.n})` : ""}</TabsTrigger>)}</TabsList>
      </Tabs>}
      <FlatCtx.Provider value={cur.label}><div className={cx(list.length > 1 && "mt-6", "space-y-10")}><Fragment key={cur.key}>{cur.node}</Fragment></div></FlatCtx.Provider>
    </div>);
}

/** one section of a record page in its own card; its title row takes the section's info icon */
function RecordCard({ label, n, flat, act, children }: { label: string; n?: number; flat: string; act?: React.ReactNode; children: React.ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <Card className="p-0">
      <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-3 sm:px-6 dark:border-gray-800"><h2 className="font-semibold text-gray-900 dark:text-gray-50">{label}</h2>{n != null && <Badge variant="neutral">{n}</Badge>}<span ref={setSlot} className="contents" />{act && <div className="ms-auto">{act}</div>}</div>
      <InfoSlot.Provider value={slot}><FlatCtx.Provider value={flat}><div className="space-y-10 p-4 sm:p-6">{children}</div></FlatCtx.Provider></InfoSlot.Provider>
    </Card>);
}
