// Tremor Drawer [v1.0.0]

import * as React from "react"
import * as DrawerPrimitives from "@radix-ui/react-dialog"
import { RiCloseLine } from "@remixicon/react"

import { useReturnFocus } from "@/lib/focus-back"

import { cx } from "./utils"
import { focusRing } from "./utils"
import { Button } from "./Button"
import { boIcon } from "@/lib/boIcon";
import { MdClose } from "react-icons/md";
const BoCloseLine = boIcon(RiCloseLine, MdClose);

const Drawer = (
  props: React.ComponentPropsWithoutRef<typeof DrawerPrimitives.Root>,
) => {
  return <DrawerPrimitives.Root tremor-id="tremor-raw" {...props} />
}
Drawer.displayName = "Drawer"

const DrawerTrigger = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitives.Trigger>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitives.Trigger>
>(({ className, ...props }, ref) => {
  return (
    <DrawerPrimitives.Trigger ref={ref} className={cx(className)} {...props} />
  )
})
DrawerTrigger.displayName = "Drawer.Trigger"

const DrawerClose = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitives.Close>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitives.Close>
>(({ className, ...props }, ref) => {
  return (
    <DrawerPrimitives.Close ref={ref} className={cx(className)} {...props} />
  )
})
DrawerClose.displayName = "Drawer.Close"

const DrawerPortal = DrawerPrimitives.Portal

DrawerPortal.displayName = "DrawerPortal"

const DrawerOverlay = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitives.Overlay>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitives.Overlay>
>(({ className, ...props }, forwardedRef) => {
  return (
    <DrawerPrimitives.Overlay
      ref={forwardedRef}
      className={cx(
        // base
        "fixed inset-0 z-50 overflow-y-auto",
        // background color
        "bg-black/30",
        // transition
        "data-[state=closed]:animate-hide data-[state=open]:animate-dialog-overlay-show",
        className,
      )}
      {...props}
      style={{
        animationDuration: "400ms",
        animationFillMode: "backwards",
      }}
    />
  )
})

DrawerOverlay.displayName = "DrawerOverlay"

const DrawerContent = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitives.Content>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitives.Content> & {
    // local change: which edge the drawer opens from (Tremor's default is the right)
    side?: "left" | "right"
    // local change: centered — the Foodics Console filter pop-up (a centered window instead of a side panel), in the back office
    centered?: boolean
    // local change: overlay={false} for a drawer used with modal={false} (Radix draws no overlay then, and the content sits inside it)
    overlay?: boolean
  }
>(({ className, side = "right", centered = false, overlay = true, onOpenAutoFocus, onCloseAutoFocus, ...props }, forwardedRef) => {
  // local change: focus goes back to what opened the drawer (Radix only does this for a Trigger)
  const back = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus)
  const content = (
        <DrawerPrimitives.Content
          ref={forwardedRef}
          data-centered={centered ? "" : undefined}
          className={cx(
            // base
            "fixed inset-y-2 z-50 flex flex-1 flex-col overflow-y-auto rounded-md border p-4 shadow-lg focus:outline-hidden",
            side === "left"
              ? "left-2 w-[calc(100vw-1rem)] max-w-72"
              : "mx-auto w-[95vw] max-sm:inset-x-2 sm:inset-y-2 sm:end-2 sm:max-w-lg sm:p-6",   // local change: end (the left edge right to left)
            // border color
            "border-gray-200 dark:border-gray-900",
            // background color
            "bg-white dark:bg-[#090E1A]",
            // transition
            side === "left"
              ? "data-[state=closed]:animate-drawer-slide-out-left data-[state=open]:animate-drawer-slide-in-left"
              : "data-[state=closed]:animate-drawer-slide-right-and-fade data-[state=open]:animate-drawer-slide-left-and-fade rtl:data-[state=closed]:animate-drawer-slide-out-left rtl:data-[state=open]:animate-drawer-slide-in-left",
            // centered (back office only): the Foodics filter window, 384px wide, 20px from the top
            centered && "in-[.bo]:inset-x-0! in-[.bo]:top-5! in-[.bo]:bottom-auto! in-[.bo]:mx-auto! in-[.bo]:h-fit in-[.bo]:max-h-[calc(100dvh-40px)] in-[.bo]:w-[calc(100vw-2rem)] in-[.bo]:max-w-sm! in-[.bo]:p-0 in-[html.bo:not(.dark)]:border-transparent in-[.bo]:shadow-(--shadow-fx) in-[.bo]:data-[state=open]:animate-dialog-content-show in-[.bo]:[&>*]:mx-0 in-[.bo]:[&>*]:px-5 in-[.bo]:[&>*:first-child]:border-b in-[.bo]:[&>*:first-child]:border-gray-200 in-[.bo]:[&>*:first-child]:py-4 dark:in-[.bo]:[&>*:first-child]:border-gray-800 in-[.bo]:[&>*:last-child]:mx-0 in-[.bo]:[&>*:last-child]:mb-0 in-[.bo]:[&>*:last-child]:py-4",
            focusRing,
            className,
          )}
          {...props}
          {...back}
        />
  )
  return (
    <DrawerPortal>
      {overlay ? <DrawerOverlay>{content}</DrawerOverlay> : content}
    </DrawerPortal>
  )
})

DrawerContent.displayName = "DrawerContent"

const DrawerHeader = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<"div">
>(({ children, className, ...props }, ref) => {
  return (
    <div
      ref={ref}
      className="flex items-start justify-between gap-x-4 border-b border-gray-200 pb-4 dark:border-gray-900"
      {...props}
    >
      <div className={cx("mt-1 flex flex-col gap-y-1", className)}>
        {children}
      </div>
      <DrawerPrimitives.Close asChild>
        <Button
          variant="ghost"
          aria-label="Close"
          className="aspect-square p-1 hover:bg-gray-100 dark:hover:bg-gray-400/10"
        >
          <BoCloseLine className="size-6" aria-hidden="true" />
        </Button>
      </DrawerPrimitives.Close>
    </div>
  )
})

DrawerHeader.displayName = "Drawer.Header"

const DrawerTitle = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitives.Title>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitives.Title>
>(({ className, ...props }, forwardedRef) => (
  <DrawerPrimitives.Title
    ref={forwardedRef}
    className={cx(
      // base
      "text-base font-semibold",
      // text color
      "text-gray-900 dark:text-gray-50",
      className,
    )}
    {...props}
  />
))

DrawerTitle.displayName = "DrawerTitle"

const DrawerBody = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<"div">
>(({ className, ...props }, ref) => {
  return <div ref={ref} className={cx("flex-1 py-4", className)} {...props} />
})
DrawerBody.displayName = "Drawer.Body"

const DrawerDescription = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitives.Description>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitives.Description>
>(({ className, ...props }, forwardedRef) => {
  return (
    <DrawerPrimitives.Description
      ref={forwardedRef}
      className={cx("text-gray-500 dark:text-gray-400", className)}
      {...props}
    />
  )
})

DrawerDescription.displayName = "DrawerDescription"

const DrawerFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
  return (
    <div
      className={cx(
        "flex flex-col-reverse border-t border-gray-200 pt-4 sm:flex-row sm:justify-end sm:space-x-2 dark:border-gray-900",
        className,
      )}
      {...props}
    />
  )
}

DrawerFooter.displayName = "DrawerFooter"

export {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
}
