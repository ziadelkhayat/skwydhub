// Tremor Raw Badge, with our colour names mapped to Tremor's variants (blue, gray, green, red, yellow).
import * as React from "react";
import { cx } from "@/components/tremor/utils";
import { withRender } from "./render";
import { type Color, type Size, type Variant, badgeVariants } from "./badge-variants";



export interface BadgeProps extends Omit<React.ComponentProps<"span">, "color"> { variant?: Variant; color?: Color; size?: Size; render?: React.ReactElement }

function Badge({ className, variant: _variant = "light", color = "primary", size = "default", ...props }: BadgeProps) {
  return withRender("span", { "data-slot": "badge", className: cx(badgeVariants({ color, size }), className), ...props });
}

export { Badge };
