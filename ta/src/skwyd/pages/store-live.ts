// Live store numbers for the summary tabs (kept out of SummaryTabs.tsx so that file only exports components).
import { useEffect, useState } from "react";
import { sb } from "@/lib/supabase";
/** live numbers per store (skwyd_store_live), refreshed every minute */
export function useStoreLive(br: string[] | null, brand: string, on: boolean) {
  const [L, setL] = useState<any[] | null>(null), key = JSON.stringify([br, brand, on]);
  useEffect(() => { if (!on) return; let off = false;
    const load = () => sb.rpc("skwyd_store_live", { p_branches: br && br.length ? br : null, p_brand: brand && !brand.includes(",") ? brand : null }).then(({ data }) => { if (!off) setL(data || []); });
    void load(); const t = setInterval(load, 60000); return () => { off = true; clearInterval(t); }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return L;
}
