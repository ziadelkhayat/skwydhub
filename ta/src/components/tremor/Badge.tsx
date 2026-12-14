// Tremor Badge [v1.0.0]

import React from "react"
import { tv, type VariantProps } from "tailwind-variants"

import { cx } from "./utils"

const badgeVariants = tv({
  base: cx(
    "inline-flex items-center gap-x-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset in-[.bo]:rounded-full in-[.bo]:px-2.5 in-[.bo]:font-semibold",
  ),
  variants: {
    // local change: the back office uses the Foodics Console pills — solid grey (neutral), green (success), red (error), the brand purple (default),
    // and orange on cream (warning, as Foodics' Sent To Kitchen); the orange text is darkened to #c25e00 so it reads (Foodics' #ff800a is about 2.4:1)
    variant: {
      default: [
        "bg-blue-50 text-blue-900 ring-blue-500/30 in-[html.bo:not(.dark)]:bg-blue-600 in-[html.bo:not(.dark)]:text-white in-[html.bo:not(.dark)]:ring-0",
        "dark:bg-blue-400/10 dark:text-blue-400 dark:ring-blue-400/30",
      ],
      neutral: [
        "bg-gray-50 text-gray-900 ring-gray-500/30 in-[html.bo:not(.dark)]:bg-gray-600 in-[html.bo:not(.dark)]:text-white in-[html.bo:not(.dark)]:ring-0",
        "dark:bg-gray-400/10 dark:text-gray-400 dark:ring-gray-400/20",
      ],
      success: [
        "bg-emerald-50 text-emerald-900 ring-emerald-600/30 in-[html.bo:not(.dark)]:bg-[#248a3d] in-[html.bo:not(.dark)]:text-white in-[html.bo:not(.dark)]:ring-0",
        "dark:bg-emerald-400/10 dark:text-emerald-400 dark:ring-emerald-400/20",
      ],
      error: [
        "bg-red-50 text-red-900 ring-red-600/20 in-[html.bo:not(.dark)]:bg-[#d70015] in-[html.bo:not(.dark)]:text-white in-[html.bo:not(.dark)]:ring-0",
        "dark:bg-red-400/10 dark:text-red-400 dark:ring-red-400/20",
      ],
      warning: [
        "bg-yellow-50 text-yellow-900 ring-yellow-600/30 in-[html.bo:not(.dark)]:bg-[#fff2e5] in-[html.bo:not(.dark)]:text-[#c25e00] in-[html.bo:not(.dark)]:ring-0",
        "dark:bg-yellow-400/10 dark:text-yellow-500 dark:ring-yellow-400/20",
      ],
    },
  },
  defaultVariants: {
    variant: "default",
  },
})

interface BadgeProps
  extends React.ComponentPropsWithoutRef<"span">,
  VariantProps<typeof badgeVariants> { }

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, ...props }: BadgeProps, forwardedRef) => {
    return (
      <span
        ref={forwardedRef}
        className={cx(badgeVariants({ variant }), className)}
        tremor-id="tremor-raw"
        {...props}
      />
    )
  },
)

Badge.displayName = "Badge"

export { Badge, badgeVariants, type BadgeProps }
