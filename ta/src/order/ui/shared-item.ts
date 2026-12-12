// A shared item link (?item=…) opens that item once the menu is ready (kept out of Extras.tsx so it only exports components).
import { useEffect } from "react";
import { params } from "../lib/data";
import { oos, visible } from "../lib/logic";
import { useOrder } from "../lib/store";

/** a shared item link (?item=…) opens that item once the menu is ready */
export function useSharedItem() {
  const o = useOrder();
  useEffect(() => { const id = params.get("item"); if (!id) return; const p = o.m.products.find(x => x.id === id);
    if (p && visible(o.at).some(x => x.id === id) && !oos(o.at, p)) setTimeout(() => o.setItem({ p }), 300); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the page opens    
}
