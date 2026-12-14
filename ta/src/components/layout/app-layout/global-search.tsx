// Search across the back office from the top bar: pick what to search (Menu, Customers, Orders, Inventory…), type, open the result.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/tremor/Button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/tremor/Popover";
import { Searchbar } from "@/components/tremor/Searchbar";
import { SelectNative } from "@/components/tremor/SelectNative";
import { useAccess } from "@/lib/access-lib";
import { useCol, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { fmtDate } from "@/lib/util";
import { cx } from "@/components/tremor/utils";
import { isAr, nm, tf } from "@/lib/i18n";

type Hit = { id: string; label: string; sub?: string; to: string };
const KINDS: [string, string, string][] = [
  ["menu", "Menu", "/products"], ["customers", "Customers", "/customers"], ["orders", "Orders", "/orders"], ["inventory", "Inventory", "/inv-items"],
  ["employees", "Employees", "/users"], ["stores", "Stores", "/branches"], ["suppliers", "Suppliers", "/suppliers"]];
const low = (x: unknown) => String((x as string | number | boolean | null | undefined) ?? "").toLowerCase();   // fields hold text or numbers
const has = (q: string, ...v: unknown[]) => v.some(x => low(x).includes(q));
const live = (r: Row) => !r.deleted;

/** hits from a list already kept in the browser (items, inventory, employees, stores, suppliers) */
function useLocal(col: string, on: boolean, q: string, map: (r: Row) => Hit | null, also?: string): Hit[] {
  const rows = useCol(on ? col : "brands"), extra = useCol(on && also ? also : "brands");
  if (!on || !q || !rows) return [];
  const all = [...rows, ...(also && extra ? extra : [])];
  return all.filter(live).map(r => ({ r, h: map(r) })).filter(x => x.h && has(q, x.h.label, x.h.sub, x.r.sku, x.r.barcode, x.r.phone, x.r.email, x.r.code, x.r.reference, x.r.nameAr)).slice(0, 8).map(x => x.h!);
}

export function GlobalSearch() {
  const { canOpen } = useAccess(), nav = useNavigate();
  const kinds = KINDS.filter(k => canOpen(k[2]));
  const [kind, setKind] = useState(kinds[0]?.[0] || "menu"), [q, setQ] = useState(""), [open, setOpen] = useState(false), [remote, setRemote] = useState<Hit[] | null>(null), [act, setAct] = useState(0);
  const box = useRef<HTMLDivElement>(null), qq = q.trim().toLowerCase();
  const menu = useLocal("products", kind === "menu", qq, r => ({ id: r.id, label: nm(r, true), sub: r.sku || tf("Item"), to: "/item?id=" + r.id }));
  const opts = useLocal("modifier_options", kind === "menu", qq, r => ({ id: r.id, label: nm(r, true), sub: (r.sku ? r.sku + " · " : "") + tf("Modifier option"), to: "/option?id=" + r.id }));
  const inv = useLocal("inv_items", kind === "inventory", qq, r => ({ id: r.id, label: nm(r, true), sub: r.sku || tf("Inventory product"), to: "/inv-item?id=" + r.id }));
  const emp = useLocal("users", kind === "employees", qq, r => r.role === "owner" || r.role === "admin" ? null : ({ id: r.id, label: r.name, sub: r.phone || r.email || "", to: "/employee?id=" + r.id }));
  const st = useLocal("branches", kind === "stores", qq, r => ({ id: r.id, label: nm(r, true), sub: r.code || "", to: "/store?id=" + r.id }));
  const sup = useLocal("suppliers", kind === "suppliers", qq, r => ({ id: r.id, label: r.name, sub: r.code || r.phone || "", to: "/supplier?id=" + r.id }));
  // customers and orders are searched on the server (there can be many)
  const [qSeen, setQSeen] = useState<string | null>(null);
  if (qq + "|" + kind !== qSeen) { setQSeen(qq + "|" + kind); setRemote(null); }   // a new search starts empty
  useEffect(() => {
    if (!qq || (kind !== "customers" && kind !== "orders")) return;
    let off = false; const tm = setTimeout(async () => {
      const like = "%" + q.trim().replace(/[%,()]/g, "") + "%", num = /^\d+$/.test(q.trim());
      if (kind === "customers") {
        const { data } = await sb.from("customers").select("id,name,phone").is("deleted_at", null).or(`name.ilike.${like},phone.ilike.${like.replace(/\s/g, "")}`).limit(8);
        if (!off) setRemote((data || []).map((c: any) => ({ id: c.id, label: c.name || tf("Unnamed"), sub: c.phone, to: "/customer?id=" + c.id })));
      } else {
        const f = num ? `ref.eq.${q.trim()},invoice_no.eq.${q.trim()},phone.ilike.${like}` : `customer_name.ilike.${like},phone.ilike.${like},ref.ilike.${like}`;
        const { data } = await sb.from("orders").select("id,ref,invoice_no,customer_name,total,created_at").or(f).order("created_at", { ascending: false }).limit(8);
        if (!off) setRemote((data || []).map((o: any) => ({ id: o.id, label: tf("Order {n}", { n: o.ref || o.invoice_no || "" }), sub: [o.customer_name, fmtDate(o.created_at)].filter(Boolean).join(" · "), to: "/order?id=" + o.id })));
      } }, 250);
    return () => { off = true; clearTimeout(tm); };
  }, [qq, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const hits: Hit[] = kind === "menu" ? [...menu, ...opts].slice(0, 8) : kind === "inventory" ? inv : kind === "employees" ? emp : kind === "stores" ? st : kind === "suppliers" ? sup : remote || [];
  const go = (h?: Hit) => { if (!h) return; setOpen(false); setQ(""); void nav(h.to); };
  if (!kinds.length) return null;
  return (
    <Popover open={open && !!qq} onOpenChange={setOpen}>
    <PopoverAnchor asChild><div ref={box} className="flex w-full max-w-md items-center gap-2">
        <SelectNative aria-label={tf("Search in")} value={kind} onChange={e => { setKind(e.target.value); setAct(0); setOpen(!!q); }} className="w-fit shrink-0">
          {kinds.map(([k, l]) => <option key={k} value={k}>{tf(l)}</option>)}</SelectNative>
        <Searchbar value={q} onChange={e => { setQ(e.target.value); setOpen(true); setAct(0); }} onFocus={() => q && setOpen(true)} placeholder={tf("Search {x}…", { x: tf(kinds.find(k => k[0] === kind)?.[1] || "").toLowerCase() })}
          onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); setAct(a => Math.min(a + 1, hits.length - 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAct(a => Math.max(a - 1, 0)); } else if (e.key === "Enter") go(hits[act]); else if (e.key === "Escape") setOpen(false); }}
          className="min-w-0 flex-1" aria-label={tf("Search")} />
      </div></PopoverAnchor>
      {/* the results under the search box: typing stays in the box (focus isn't moved), a click on the box itself doesn't close them */}
      <PopoverContent dir={isAr() ? "rtl" : undefined} align="start" sideOffset={6} className="w-[var(--radix-popover-trigger-width)] p-1" onOpenAutoFocus={e => e.preventDefault()} onCloseAutoFocus={e => e.preventDefault()}
        onInteractOutside={e => { if (box.current?.contains(e.target as Node)) e.preventDefault(); }}>
        {!hits.length ? <p className="px-3 py-2.5 text-sm text-gray-500 dark:text-gray-400">{(kind === "customers" || kind === "orders") && remote === null ? tf("Searching…") : tf("No matches.")}</p>
          : hits.map((h, i) => <Button key={h.id} type="button" variant="ghost" onMouseEnter={() => setAct(i)} onClick={() => go(h)}
            className={cx("flex w-full justify-between gap-3 rounded-sm border-0 py-2 ps-2 pe-1 text-start font-normal hover:bg-gray-100 dark:hover:bg-gray-900", i === act && "bg-gray-100 dark:bg-gray-900")}>
            <span className="truncate font-medium text-gray-900 dark:text-gray-50">{h.label}</span>{h.sub && <span className="shrink-0 truncate text-xs text-gray-500 dark:text-gray-400">{h.sub}</span>}</Button>)}
      </PopoverContent>
    </Popover>
  );
}
