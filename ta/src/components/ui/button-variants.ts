// The Button look (buttonVariants), kept out of button.tsx so that file only exports components.
import { buttonVariants as tremorButton } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";
export const VARIANT = { default: "primary", outline: "secondary", secondary: "secondary", light: "light", ghost: "ghost", destructive: "destructive", link: "ghost" } as const;
// Tremor's Button has one size; the smaller ones only tighten its padding
export const SIZE = {
  default: "gap-2",
  xs: "gap-1.5 px-2 py-1 text-xs",
  sm: "gap-1.5 px-2.5 py-1.5",
  lg: "gap-2",
  icon: "aspect-square p-2",
  "icon-xs": "aspect-square p-1",
  "icon-sm": "aspect-square p-1.5",
  "icon-lg": "aspect-square p-2.5",
} as const;
export type Variant = keyof typeof VARIANT;
export type Size = keyof typeof SIZE;
export function buttonVariants({ variant = "default", size = "default", className }: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cx(
    tremorButton({ variant: VARIANT[variant] }),
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    SIZE[size],
    variant === "link" && "border-0 p-0 font-normal text-blue-500 shadow-none hover:bg-transparent hover:underline dark:text-blue-500",
    className,
  );
}
