// Online table booking on the ordering page: is it on for this brand (asked once per page), and the shapes the server returns.
import { useSyncExternalStore } from "react";
import { sb } from "@/lib/supabase";
import { PREVIEW } from "./data";
import { useOrder } from "./store";

export type BookInfo = { online: boolean; stores?: { id: string; name: string }[]; maxParty?: number; days?: number; lead?: number; slot?: number; kept?: number; note?: string };
export type Slot = { at: string; t: string; ok: boolean };
export type MyBooking = { id: string; at: string; party: number; status: string; branch_id: string; notes?: string | null };

// is booking on for this brand: asked once per page
let INFO: BookInfo | null = null, asked = ""; const subs = new Set<() => void>();
function ask(brand: string) { if (asked === brand) return; asked = brand;
  void sb.rpc("skwyd_web_book_info", { p_brand: brand }).then(r => { INFO = (r.data as BookInfo) || { online: false }; subs.forEach(f => f()); }, () => {}); }
export function useBookInfo(): BookInfo | null {
  const o = useOrder(); if (!PREVIEW) ask(o.m.brand.id);
  return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => INFO, () => INFO);
}

