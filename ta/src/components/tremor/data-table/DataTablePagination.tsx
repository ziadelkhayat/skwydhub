import { Button } from "../Button"
import { cx } from "../utils"
import { MdChevronRight, MdKeyboardArrowLeft, MdKeyboardDoubleArrowLeft, MdKeyboardDoubleArrowRight } from "react-icons/md";
import type { Table } from "@tanstack/react-table"
import { t as tr } from "@/lib/i18n"

interface DataTablePaginationProps<TData> {
  table: Table<TData>
  pageSize: number
  selectable?: boolean
  total?: number
}

export function DataTablePagination<TData>({
  table,
  pageSize,
  selectable = true,
  total,
}: DataTablePaginationProps<TData>) {
  const paginationButtons = [
    {
      icon: MdKeyboardDoubleArrowLeft,
      onClick: () => table.setPageIndex(0),
      disabled: !table.getCanPreviousPage(),
      srText: tr("First page"),
      mobileView: "hidden sm:block in-[.bo]:sm:hidden",
    },
    {
      icon: MdKeyboardArrowLeft,
      onClick: () => table.previousPage(),
      disabled: !table.getCanPreviousPage(),
      srText: tr("Previous page"),
      mobileView: "",
    },
    {
      icon: MdChevronRight,
      onClick: () => table.nextPage(),
      disabled: !table.getCanNextPage(),
      srText: tr("Next page"),
      mobileView: "",
    },
    {
      icon: MdKeyboardDoubleArrowRight,
      onClick: () => table.setPageIndex(table.getPageCount() - 1),
      disabled: !table.getCanNextPage(),
      srText: tr("Last page"),
      mobileView: "hidden sm:block in-[.bo]:sm:hidden",
    },
  ]

  const totalRows = total ?? table.getFilteredRowModel().rows.length
  const currentPage = table.getState().pagination.pageIndex
  const firstRowIndex = totalRows ? currentPage * pageSize + 1 : 0
  const lastRowIndex = Math.min(totalRows, firstRowIndex + pageSize - 1)

  return (
    <div className="flex items-center justify-between">
      <div className="text-sm tabular-nums text-gray-500 in-[.bo]:invisible dark:text-gray-400">
        {selectable ? tr("{n} of {m} row(s) selected.", { n: table.getFilteredSelectedRowModel().rows.length, m: totalRows }) : tr("{n} row(s)", { n: totalRows })}
      </div>
      <div className="flex items-center gap-x-6 lg:gap-x-8">
        <p className="hidden text-sm tabular-nums text-gray-500 dark:text-gray-400 sm:block">
          {tr("Showing")}{" "}
          <span className="font-medium text-gray-900 dark:text-gray-50">
            {firstRowIndex}-{lastRowIndex}
          </span>{" "}
          {tr("of")}{" "}
          <span className="font-medium text-gray-900 dark:text-gray-50">
            {totalRows.toLocaleString("en-US")}
          </span>
        </p>
        <div className="flex items-center gap-x-1.5">
          {paginationButtons.map((button, index) => (
            <Button
              key={index}
              variant="secondary"
              className={cx(button.mobileView, "p-1.5")}
              onClick={() => {
                button.onClick()
                table.resetRowSelection()
              }}
              disabled={button.disabled}
            >
              <span className="sr-only">{button.srText}</span>
              <button.icon className="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}
