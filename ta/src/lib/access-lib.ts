// What the signed-in user may open: their roles and the business's plan (kept out of access.tsx so that file only exports components).
import { useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth-context";
import { useCol } from "@/lib/db";
import { sb } from "@/lib/supabase";
let SUB: any = undefined; const subs = new Set<() => void>(); let started = false;
async function loadSub() { try { const r = await sb.rpc("skwyd_my_subscription"); SUB = r.error ? null : r.data || null; } catch { SUB = null; } subs.forEach(f => f()); }
export function useSub() {
  return useSyncExternalStore(f => { subs.add(f); if (!started) { started = true; void loadSub(); setInterval(() => { if (!document.hidden) void loadSub(); }, 600000); } return () => { subs.delete(f); }; }, () => SUB, () => SUB);
}
const G: [string, string | null, string[]][] = [
  ["bo_dashboard", null, [""]], ["bo_orders", null, ["orders", "order"]], ["bo_callcenter", "call_center", ["call-center", "call-center-order"]], ["bo_customers", null, ["customers", "customer", "reservations"]],
  ["bo_reports", null, ["sales-reports", "business-reports", "analysis-reports", "employee-reports"]],
  ["bo_reports", "inventory", ["inventory-reports", "inv-levels", "inv-history", "purchasing"]],
  ["bo_marketing", "marketing", ["discounts", "loyalty", "gift-cards", "promotions", "coupons"]],
  ["bo_menu", null, ["products", "categories", "modifiers", "modifier-options", "variants", "combos", "allergens", "branch-menu", "item", "modifier", "option"]],
  ["bo_inventory", "inventory", ["inv-items", "inv-categories", "warehouses", "suppliers", "po", "purchase-orders", "transfer-orders", "transfers", "production", "inventory-count", "quantity-adjustments", "cost-adjustments", "spot-check", "count-sheets", "order-transactions", "inv-item", "supplier", "warehouse"]],
  ["bo_manage", "online_ordering", ["online-ordering", "delivery-zones", "delivery-charges"]],
  ["bo_staff", null, ["users", "roles", "schedule", "time-clock", "requests", "payroll", "documents", "team-chat", "tasks", "knowledge", "employee"]],
  ["bo_manage", null, ["brands", "branches", "devices", "taxes", "tax-groups", "currency", "payment-methods", "order-sources", "charges", "kitchen-flows", "reasons", "tags", "applications", "brand", "store", "subscription"]],
  ["bo_manage", "marketplace", ["marketplace"]],
];
const OF: Record<string, [string, string | null]> = {}; G.forEach(([p, m, l]) => l.forEach(r => OF[r] = [p, m]));
export function useAccess() {
  const { staff } = useAuth(), users = useCol("users"), roles = useCol("roles"), sub = useSub();
  const full = !staff?.role || staff.role === "owner" || staff.role === "admin" || !!staff.viewAs;
  let perms: string[] | null = null;
  if (!full) { const u = (users || []).find(x => !x.deleted && x.userId && x.userId === staff!.userId), ids: string[] = u ? (u.roleIds?.length ? u.roleIds : u.roleId ? [u.roleId] : []) : [];
    const rs = (roles || []).filter(r => !r.deleted && ids.includes(r.id)); perms = rs.length ? [...new Set(rs.flatMap(r => r.permissions || []))] : ["bo_dashboard", "bo_orders", "bo_callcenter", "bo_customers"]; }
  const planHas = (mod: string | null) => !mod || !sub || sub.complimentary || !Array.isArray(sub.modules) || sub.modules.includes(mod);
  const route = (path: string) => path.replace(/^\/+/, "").split(/[/?]/)[0];
  const info = (path: string) => OF[route(path)] || null;
  const allowed = (path: string) => { const i = info(path); if (!i || !perms) return true; const [need] = i; return perms.includes(need); };   // Manage Settings doesn't open Employee Management (pay); the database checks the same
  const inPlan = (path: string) => { const i = info(path); return !i || planHas(i[1]); };
  return { ready: full || (!!users && !!roles), perms, sub, allowed, inPlan, canOpen: (p: string) => allowed(p) && inPlan(p), modOf: (p: string) => info(p)?.[1] || null,
    mayDo: (perm: string) => !perms || perms.includes(perm) || perms.includes("bo_manage") };
}
