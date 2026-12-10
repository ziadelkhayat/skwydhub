// Tremor Raw Card [v0.0.1]

import { Slot } from "@radix-ui/react-slot"
import React from "react"

import { cx } from "./utils"

interface CardProps extends React.ComponentPropsWithoutRef<"div"> {
  asChild?: boolean
}

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, asChild, ...props }, forwardedRef) => {
    const Component = asChild ? Slot : "div"
    return (
      <Component
        ref={forwardedRef}
        className={cx(
          // base
          "relative w-full rounded-lg border p-6 text-left shadow-sm",
          // portal look: soft shadow, no line, rounder (Cards 2)
          // light: white tiles with a pale violet hairline on the violet-tinted page; dark: #1A1730 tiles with a #2B2748 line
          "portal:rounded-[20px] portal:border-[#E9E7FB] portal:shadow-[0_1px_2px_rgb(83_74_183/0.05)] portal:transition-[box-shadow,border-color] portal:duration-150 dark:portal:border-[#2B2748] dark:portal:bg-[#1A1730] dark:portal:shadow-none",
          // background color
          "bg-white dark:bg-[#090E1A]",
          // border color
          "border-gray-200 dark:border-gray-800",   // dark: a border that shows on the dark page
          className,
        )}
        {...props}
      />
    )
  },
)

Card.displayName = "Card"

export { Card, type CardProps }
