// Tremor Accordion [v0.0.1]

import React from "react"
import * as AccordionPrimitives from "@radix-ui/react-accordion"
import { RiAddLine } from "@remixicon/react"
import { MdKeyboardArrowDown } from "react-icons/md"

import { cx, focusRing } from "./utils"
import { boIcon } from "@/lib/boIcon";
import { MdAdd } from "react-icons/md";
const BoAddLine = boIcon(RiAddLine, MdAdd);

const Accordion = AccordionPrimitives.Root

Accordion.displayName = "Accordion"

const AccordionTrigger = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitives.Trigger>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitives.Trigger>
>(({ className, children, ...props }, forwardedRef) => (
  <AccordionPrimitives.Header className="flex">
    <AccordionPrimitives.Trigger
      className={cx(
        // base
        "group flex flex-1 cursor-pointer items-center justify-between py-3 text-start text-sm font-medium leading-none",
        // text color
        "text-gray-900 dark:text-gray-50",
        // disabled
        "data-disabled:cursor-default data-disabled:text-gray-400 dark:data-disabled:text-gray-600",
        //focus
        focusRing,
        className,
      )}
      {...props}
      ref={forwardedRef}
    >
      {children}
      <BoAddLine
        className={cx(
          // base
          "size-5 shrink-0 in-[.bo]:hidden transition-transform duration-150 ease-[cubic-bezier(0.87,_0,_0.13,_1)] group-data-[state=open]:-rotate-45",
          // text color
          "text-gray-500 dark:text-gray-400",
          // disabled
          "group-data-disabled:text-gray-300 dark:group-data-disabled:text-gray-700",
        )}
        aria-hidden="true"
        focusable="false"
      />
      {/* local change: the back office (Foodics Console) opens a group with a chevron that turns over, not a + */}
      <MdKeyboardArrowDown className="hidden size-6 shrink-0 transition-transform duration-150 in-[.bo]:block group-data-[state=open]:rotate-180" aria-hidden="true" />
    </AccordionPrimitives.Trigger>
  </AccordionPrimitives.Header>
))

AccordionTrigger.displayName = "AccordionTrigger"

const AccordionContent = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitives.Content>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitives.Content>
>(({ className, children, ...props }, forwardedRef) => (
  <AccordionPrimitives.Content
    ref={forwardedRef}
    className={cx(
      "transform-gpu data-[state=closed]:animate-accordion-close data-[state=open]:animate-accordion-open",
    )}
    {...props}
  >
    <div
      className={cx(
        // base
        "overflow-hidden pb-4 text-sm",
        // text color
        "text-gray-700 dark:text-gray-200",
        className,
      )}
    >
      {children}
    </div>
  </AccordionPrimitives.Content>
))

AccordionContent.displayName = "AccordionContent"

const AccordionItem = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitives.Item>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitives.Item>
>(({ className, ...props }, forwardedRef) => (
  <AccordionPrimitives.Item
    ref={forwardedRef}
    className={cx(
      // base
      "overflow-hidden border-b first:mt-0",
      // border color
      "border-gray-200 dark:border-gray-800",
      className,
    )}
    tremor-id="tremor-raw"
    {...props}
  />
))

AccordionItem.displayName = "AccordionItem"

export { Accordion, AccordionContent, AccordionItem, AccordionTrigger }
