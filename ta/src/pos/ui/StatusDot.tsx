// Order status, style E: a coloured dot and the status in plain text (colours in status-lib.ts).
import { stCol } from "./status-lib";
import { t as tr } from "@/lib/i18n";
export function StatusDot({ label, className }: { label: string; className?: string }) {
  return <span className={"inline-flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-gray-700 dark:text-gray-200 " + (className || "")}>
    <span className={"size-2 shrink-0 rounded-full ring-[3px] " + stCol(label)} />{label.split(" · ").map((x, i) => (i ? " · " + x : tr(x))).join("")}</span>;   // the colour from the English label; the status shown in the page's language (what follows " · " is a name)
}
