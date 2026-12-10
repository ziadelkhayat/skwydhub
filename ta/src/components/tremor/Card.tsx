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
          // light: white tiles with a pale blue hairline on the blue-tinted page; dark: #0F1826 tiles with a #1E2C40 line
          "portal:rounded-[20px] portal:border-[#DDE9F6] portal:shadow-[0_1px_2px_rgb(24_95_165/0.05)] portal:transition-[box-shadow,border-color] portal:duration-150 dark:portal:border-[#1E2C40] dark:portal:bg-[#0F1826] dark:portal:shadow-none",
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
