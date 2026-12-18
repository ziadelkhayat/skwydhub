// A record page laid out as "photo on top, sections as tabs": a card with the photo, name, a ⋮ menu and up to three
// numbers, then line tabs, one section at a time. The open tab is kept in the address (?tab=), so a refresh stays on it.
// Blocks inside a tab show without their left title column (record-lib FlatCtx).
import { Fragment } from "react";
import { Link, useSearchParams } from "react-router";
import { RiArrowLeftLine, RiImageLine, RiMore2Line } from "@remixicon/react";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/portal/dashboard/src/components/Dropdown";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { FlatCtx } from "./record-lib";

export type MenuItem = { label: string; onSelect: () => void; danger?: boolean } | false | null | undefined;
export type Tab = { key: string; label: string; n?: number; node: React.ReactNode } | false | null | undefined;

export function RecordHead({ back, backLabel, image, noImage, title, deleted, sub, actions, menu, stats }: {
  back: string; backLabel: string; image?: string; noImage?: boolean; title: string; deleted?: boolean; sub?: string;
  actions?: React.ReactNode; menu?: MenuItem[]; stats?: [string, React.ReactNode][] }) {
  const items = (menu || []).filter(Boolean) as Exclude<MenuItem, false | null | undefined>[];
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
        {stats && stats.length > 0 && <dl className="grid grid-cols-3 gap-2 border-t border-gray-200 p-3 sm:gap-3 sm:p-4 dark:border-gray-800">
          {stats.map(([l, v]) => <div key={l} className="min-w-0 rounded-md bg-gray-50 px-3 py-2 dark:bg-gray-900"><dt className="truncate text-xs text-gray-500">{l}</dt><dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-gray-900 sm:text-lg dark:text-gray-50">{v}</dd></div>)}</dl>}
      </Card>
    </>);
}

export function RecordTabs({ tabs }: { tabs: Tab[] }) {
  const list = tabs.filter(Boolean) as Exclude<Tab, false | null | undefined>[], [sp, setSp] = useSearchParams();
  const cur = list.find(t => t.key === sp.get("tab")) || list[0];
  if (!cur) return null;
  return (
    <div className="mt-6">
      {list.length > 1 && <Tabs value={cur.key} onValueChange={k => setSp(p => { const n = new URLSearchParams(p); n.set("tab", k); return n; }, { replace: true })}>
        <TabsList variant="line" className="overflow-x-auto">{list.map(t => <TabsTrigger key={t.key} value={t.key} className="whitespace-nowrap">{t.label}{t.n != null ? ` (${t.n})` : ""}</TabsTrigger>)}</TabsList>
      </Tabs>}
      <FlatCtx.Provider value={cur.label}><div className={cx(list.length > 1 && "mt-6", "space-y-10")}><Fragment key={cur.key}>{cur.node}</Fragment></div></FlatCtx.Provider>
    </div>);
}
