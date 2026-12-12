// The Badge look (badgeVariants), kept out of badge.tsx so that file only exports components.
import { badgeVariants as tremorBadge } from "@/components/tremor/Badge";
import { cx } from "@/components/tremor/utils";
export type Color = "primary" | "success" | "error" | "warning" | "info" | "gray" | "light" | "dark";
export type Variant = "light" | "solid" | "ghost";
export type Size = "sm" | "default" | "lg";
const TONE = { primary: "default", info: "default", success: "success", error: "error", warning: "warning", gray: "neutral", light: "neutral", dark: "neutral" } as const;
export function badgeVariants({ color = "primary", size = "default" }: { variant?: Variant; color?: Color; size?: Size } = {}) {
  return cx(tremorBadge({ variant: TONE[color] }), "w-fit shrink-0 [&>svg]:pointer-events-none [&>svg]:size-3 [&>svg]:shrink-0", size === "lg" && "px-2 py-1 text-sm");
}
