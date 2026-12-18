"use no memo" // portal: TanStack Table hands these parts the same table object each render, so the React Compiler would show stale counts and filters
import { RiArrowDownSLine, RiArrowUpSLine } from "@remixicon/react"
import type { Column } from "@tanstack/react-table"

import { cx } from "@/portal/dashboard/src/lib/utils"

interface DataTableColumnHeaderProps<TData, TValue>
  extends React.HTMLAttributes<HTMLDivElement> {
  column: Column<TData, TValue>
  title: string
}

export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <div className={cx(className)}>{title}</div>
  }

  return (
    <div
      onClick={column.getToggleSortingHandler()}
      // portal: title and sort arrows always on one line (right-aligned columns keep them together on the right)
      className="-mx-2 inline-flex cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-900"
    >
      <span>{title}</span>
      {column.getCanSort() ? (
        <div className="flex shrink-0 flex-col -space-y-2">
          <RiArrowUpSLine
            className={cx(
              "size-3.5 text-gray-900 dark:text-gray-50",
              column.getIsSorted() === "desc" ? "opacity-30" : "",
            )}
            aria-hidden="true"
          />
          <RiArrowDownSLine
            className={cx(
              "size-3.5 text-gray-900 dark:text-gray-50",
              column.getIsSorted() === "asc" ? "opacity-30" : "",
            )}
            aria-hidden="true"
          />
        </div>
      ) : null}
    </div>
  )
}
