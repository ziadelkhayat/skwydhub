// Skwyd data for the portal pages: the business's settings, stores and brands, its time zone and business-day start,
// money formatting, and the sales summary (rpc skwyd_dashboard). The data comes through the shared live cache (lib/db).
import { useEffect, useState } from "react";
import { useCol, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { money as fmtMoney, sym } from "@/lib/util";
import { cutOf, iso, tzOf } from "@/skwyd/ui/date-lib";

export { iso };
export const money = (n: unknown) => fmtMoney(n);
export const currency = () => sym();
export const count = (n: unknown) => (Number(n) || 0).toLocaleString("en-US");

export function useBiz() {
  const sets = useCol("settings"), br = useCol("branches"), bd = useCol("brands");
  const co = ((sets || []).find((x: Row) => x.id === "company") || {}) as Record<string, any>;
  const stores = (br || []).filter((x: Row) => x.active !== false && !x.settings?.deletedAt && !x.deleted);
  const brands = (bd || []).filter((x: Row) => !x.deleted);
  return { ready: !!sets && !!br && !!bd, co, tz: tzOf(co), stores, brands };
}

/** the business-day start (minutes after midnight) of the stores shown: the most common one when they differ */
export function cutFor(stores: Row[], co: Record<string, any>, ids?: string[] | null) {
  const c: Record<number, number> = {};
  (ids?.length ? stores.filter(s => ids.includes(String(s.id))) : stores).forEach(s => { const k = cutOf(s.settings?.dayStart || co.dayEnd); c[k] = (c[k] || 0) + 1; });
  const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return top ? +top[0] : cutOf(co.dayEnd);
}

export type Summary = {
  orders: number; net: number; payments: number; discount: number; tax: number; deliveryFees: number;
  refunds: { n: number; v: number }; voids: { n: number; v: number }; declined: { n: number; v: number }; open: number;
  hours: { h: number; n: number; net: number; pay: number; disc: number; ret: number }[];
  days: { d: string; n: number; net: number; pay: number; disc: number; ret: number }[];
  branches: { id: string; n: number; net: number }[]; types: { k: string; n: number; net: number }[]; channels: { k: string; n: number; net: number }[];
  payMethods: { k: string; n: number; v: number }[]; products: { name: string; qty: number; v: number }[];
};

/** the sales summary of business days from..to (yyyy-mm-dd), for some stores or all */
export function useSummary(from: string | null, to: string | null, stores: string[] | null, tz: string, cut: number, ready: boolean) {
  const key = ready && from && to ? [from, to, (stores || []).join(","), tz, cut].join("|") : "";
  const [res, setRes] = useState<{ key: string; data: Summary | null; error: string }>({ key: "", data: null, error: "" });
  useEffect(() => {
    if (!key || !from || !to) return;
    let off = false;
    const days = Math.round((+new Date(to + "T12:00:00Z") - +new Date(from + "T12:00:00Z")) / 86400000) + 1;
    void sb.rpc("skwyd_dashboard", { p_day: to, p_days: days, p_branches: stores?.length ? stores : null, p_brand: null, p_tz: tz, p_cut: cut })
      .then(({ data, error }) => { if (!off) setRes({ key, data: (data as Summary) || null, error: error?.message || "" }); });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return res.key === key ? { data: res.data, error: res.error, loading: false } : { data: null, error: "", loading: !!key };
}

/** the days from..to as yyyy-mm-dd */
export const daysBetween = (from: string, to: string) => {
  const out: string[] = [];
  for (let t = +new Date(from + "T12:00:00Z"); t <= +new Date(to + "T12:00:00Z"); t += 86400000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};
