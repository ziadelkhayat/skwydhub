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
          // Bento (Classic light / Dark): white tiles with a hairline on the gray canvas, rounder; dark tiles #14141F with a #23233A line
          "portal:rounded-[20px] portal:border-[#ECECEF] portal:shadow-[0_1px_2px_rgb(0_0_0/0.04)] portal:transition-[box-shadow,border-color] portal:duration-300 dark:portal:border-[#23233A] dark:portal:bg-[#14141F] dark:portal:shadow-none",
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
