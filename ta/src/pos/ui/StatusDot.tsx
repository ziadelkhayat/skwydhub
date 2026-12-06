// Order status, style E: a coloured dot and the status in plain text. Every status has its own colour (POS, Call Center, back office).
const COL: Record<string, string> = {
  pending: "bg-amber-500 ring-amber-500/25", "sent to store": "bg-amber-500 ring-amber-500/25", "edit request": "bg-fuchsia-600 ring-fuchsia-600/25", "changes requested": "bg-fuchsia-600 ring-fuchsia-600/25",
  preparing: "bg-blue-600 ring-blue-600/25", active: "bg-blue-600 ring-blue-600/25", dispatched: "bg-sky-600 ring-sky-600/25", "driver assigned": "bg-indigo-600 ring-indigo-600/25", "driver accepted": "bg-indigo-600 ring-indigo-600/25",
  "driver declined": "bg-rose-700 ring-rose-700/25", "on the way": "bg-cyan-600 ring-cyan-600/25", delivered: "bg-green-700 ring-green-700/25", done: "bg-emerald-600 ring-emerald-600/25", "cash received": "bg-emerald-600 ring-emerald-600/25",
  void: "bg-red-600 ring-red-600/25", declined: "bg-rose-700 ring-rose-700/25", returned: "bg-orange-600 ring-orange-600/25", refund: "bg-orange-600 ring-orange-600/25", merged: "bg-slate-600 ring-slate-600/25",
  "waiting for call center": "bg-yellow-600 ring-yellow-600/25", "call center review": "bg-yellow-600 ring-yellow-600/25", draft: "bg-gray-400 ring-gray-400/25", scheduled: "bg-teal-600 ring-teal-600/25", "partly returned": "bg-orange-400 ring-orange-400/25", held: "bg-slate-500 ring-slate-500/25", "clocked in": "bg-emerald-600 ring-emerald-600/25", "not clocked in": "bg-gray-400 ring-gray-400/25",
};
// the colour of a status label ("Dispatched · Ali" takes Dispatched's)
export const stCol = (label: string) => COL[String(label || "").split(" · ")[0].trim().toLowerCase()] || "bg-gray-400 ring-gray-400/25";
// statuses that come from more than the status itself: Scheduled (an open order set for later), Partly Returned (done, with some items returned)
export const extraSt = (o: any): string => !o ? "" : ["draft", "pending", "active"].includes(o.status) && o.scheduledAt && +new Date(o.scheduledAt) > Date.now() ? "Scheduled"
  : o.status === "closed" && (o.returnedItems || []).length ? (allReturned(o) ? "Returned" : "Partly Returned") : "";
// every item still on the order (after voids) was returned: the order counts as Returned, not Partly Returned
export const allReturned = (o: any) => { const q = (o.items || []).reduce((a: number, i: any) => a + (+i.qty || 0), 0), r = (o.returnedItems || []).reduce((a: number, i: any) => a + (+i.qty || 0), 0); return q > 0 && r >= q; };
export function StatusDot({ label, className }: { label: string; className?: string }) {
  return <span className={"inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold text-gray-700 dark:text-gray-200 " + (className || "")}>
    <span className={"size-2 shrink-0 rounded-full ring-[3px] " + stCol(label)} />{label}</span>;
}
