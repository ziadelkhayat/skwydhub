// The picked brand and store of a page, and whether a record belongs to them (kept out of BrandStore.tsx so it only exports components).
import { inSel } from "@/components/tremor/data-table/FilterSelect";
import type { Row } from "@/lib/db";
import { useState } from "react";
export function useBrandStore() {
  const [brand, setBrand] = useState(""), [store, setStore] = useState("");
  return { brand, setBrand, store, setStore };
}
/** is a record of `branchId` in the picked brands / stores? (no store = it belongs to every store) */
export const inBS = (stores: Row[], brand: string, store: string, branchId?: string | null) =>
  !branchId ? true : (!store || inSel(store, branchId)) && (!brand || inSel(brand, stores.find(b => b.id === branchId)?.brandId));
