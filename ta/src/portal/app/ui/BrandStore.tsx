// Brand and store filters for any page: two dropdowns (the brand one only when there is more than one brand), kept in the
// address (?brand=&store=) so a refresh or a shared link keeps them. ok(row) answers whether a row belongs to the choice,
// reading the usual fields: branchId / branch_id / locationId (one store), branchIds (several; none means every store),
// brandId / brand_id and brandIds.
import { useSearchParams } from "react-router";
import { useCol, type Row } from "@/lib/db";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";

const live = (r: Row) => !r.deleted && r.active !== false;
const arr = (v: unknown): string[] => Array.isArray(v) ? v.map(String) : typeof v === "string" && v ? v.split(",").map(x => x.trim()).filter(Boolean) : [];

export function useBrandStore() {
  const brands = (useCol("brands") || []).filter(live), stores = (useCol("branches") || []).filter(live), [sp, setSp] = useSearchParams();
  const brand = sp.get("brand") || "", store = sp.get("store") || "";
  const set = (k: string, v: string) => setSp(p => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); if (k === "brand" && v && n.get("store") && stores.find(b => b.id === n.get("store"))?.brandId !== v) n.delete("store"); return n; }, { replace: true });
  const inBrand = stores.filter(b => !brand || b.brandId === brand).map(b => b.id);
  const brandOf = (sid: string) => String(stores.find(b => b.id === sid)?.brandId || "");
  /** does this row belong to the brand and store chosen? (rows for every store always do) */
  function ok(r: Record<string, any>): boolean {
    if (!brand && !store) return true;
    const one = String(r.branchId || r.branch_id || r.locationId || r.location_id || ""), many = arr(r.branchIds ?? r.branch_ids), bOne = String(r.brandId || r.brand_id || ""), bMany = arr(r.brandIds ?? r.brand_ids);
    if (store) {
      if (one) return one === store;
      if (many.length) return many.includes(store);
      if (bOne) return bOne === brandOf(store);
      if (bMany.length) return bMany.includes(brandOf(store));
      return true;
    }
    if (one) return inBrand.includes(one);
    if (many.length) return many.some(x => inBrand.includes(x));
    if (bOne) return bOne === brand;
    if (bMany.length) return bMany.includes(brand);
    return true;
  }
  const shown = stores.filter(b => !brand || b.brandId === brand).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const filter = (
    <>
      {brands.length > 1 && <Select value={brand || "all"} onValueChange={v => set("brand", v === "all" ? "" : v)}>
        <SelectTrigger className="w-full py-1.5 sm:w-40" aria-label="Brand"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All brands</SelectItem>{brands.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>}
      {stores.length > 1 && <Select value={store || "all"} onValueChange={v => set("store", v === "all" ? "" : v)}>
        <SelectTrigger className="w-full py-1.5 sm:w-44" aria-label="Store"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All stores</SelectItem>{shown.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>}
    </>);
  const brandOpts = brands.map(b => [String(b.id), String(b.name)] as [string, string]), storeOpts = (bd: string) => stores.filter(b => !bd || b.brandId === bd).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(b => [String(b.id), String(b.name)] as [string, string]);
  /** sets both at once (the filter panel's Apply) */
  const setBoth = (bd: string, st: string) => setSp(p => { const n = new URLSearchParams(p); if (bd) n.set("brand", bd); else n.delete("brand"); if (st) n.set("store", st); else n.delete("store"); return n; }, { replace: true });
  return { brand, store, ok, filter, storeIds: store ? [store] : brand ? inBrand : null as string[] | null, brandOpts, storeOpts, setBoth, many: { brands: brands.length > 1, stores: stores.length > 1 } };
}
