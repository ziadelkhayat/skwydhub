// A Skwyd list on the Tremor Dashboard template's Details table: search, column filters, sortable column headers,
// view options and pagination (all in the browser, from the data cache). Its own filter bar replaces the template's
// sample-data one; everything else is the template's parts.
import type { Row } from "@/lib/db";
import { ImportDialog } from "./ImportDialog";
import { exportRows, type IO } from "./io-lib";
import * as React from "react";
import { getCoreRowModel, getExpandedRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, flexRender, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { RiDownloadLine, RiUploadLine } from "@remixicon/react";
import { useDebouncedCallback } from "use-debounce";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/portal/dashboard/src/components/Table";
import { DataTablePagination } from "@/portal/dashboard/src/components/ui/data-table/DataTablePagination";
import { ViewOptions } from "@/portal/dashboard/src/components/ui/data-table/DataTableViewOptions";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { FilterPanel } from "./FilterPanel";
import { matches, type PanelField, type PanelValues } from "./filter-lib";
import type { useBrandStore } from "./BrandStore";

export type ListFilter = { column: string; title: string; type: "select" | "checkbox"; options: { label: string; value: string }[] };

const NO_FILTERS: ListFilter[] = [];

export function ListTable<T>({ columns, data, search, searchPlaceholder = "Search...", filters = NO_FILTERS, onRowClick, empty = "No results.", exportName, pageSize = 20, subRows, initialFilters, toolbar, panel, bs, io }: {
  columns: ColumnDef<T, any>[]; data: T[] | null; search?: string; searchPlaceholder?: string; filters?: ListFilter[];
  onRowClick?: (row: T) => void; empty?: string; exportName?: string; pageSize?: number;
  /** Foodics-style import and export (the export then uses the import template's columns) */
  io?: IO;
  /** rows shown under a row when it is opened (an item's variants); search also finds them */
  subRows?: (row: T) => T[] | undefined;
  /** filters already set when the list opens (e.g. one category, from a link) */
  initialFilters?: { id: string; value: unknown }[];
  /** more filters shown before the others (brand and store) */
  toolbar?: React.ReactNode;
  /** the Filter button's side panel: these fields, plus Brand and Store when bs is given (the page filters its rows by bs.ok) */
  panel?: PanelField<T>[];
  bs?: ReturnType<typeof useBrandStore>;
}) {
  const colsRef = React.useRef(columns);
  React.useEffect(() => { colsRef.current = columns; });
  const [pv, setPv] = React.useState<PanelValues>(() => Object.fromEntries((initialFilters || []).map(f => ["col:" + f.id, f.value as string[]])));
  // the old column filters become choice fields in the filter panel (matched on the column's own value)
  const fields = React.useMemo<PanelField<T>[]>(() => [
    ...filters.map(f => ({ id: "col:" + f.column, label: f.title, type: "choice" as const, options: f.options.map(o => [o.value, o.label] as [string, string]),
      get: (r: T) => { const col = colsRef.current.find(c => (c as any).id === f.column) as any; return col?.accessorFn ? col.accessorFn(r, 0) : (r as any)[f.column]; } })),
    ...(panel || [])], [JSON.stringify(filters), panel]); // eslint-disable-line react-hooks/exhaustive-deps
  // TanStack keeps each row's cell values until the data array changes; columns that read other data (a role's users,
  // a modifier's items) change with the columns, so a new copy of the rows is made whenever either changes
  // eslint-disable-next-line react-hooks/exhaustive-deps -- columns is a real dependency: it invalidates the cached cell values
  const rows = React.useMemo(() => (data || []).filter(r => !fields.length || matches(r, fields, pv)), [data, columns, pv, fields]);
  // oxlint-disable-next-line react/incompatible-library -- TanStack Table: React Compiler leaves this component alone, as intended
  const table = useReactTable({
    data: rows, columns, initialState: { pagination: { pageIndex: 0, pageSize } },
    getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
    ...(subRows ? { getSubRows: (r: T) => subRows(r), getExpandedRowModel: getExpandedRowModel(), filterFromLeafRows: true, paginateExpandedRows: false } : {}),
  });
  const [term, setTerm] = React.useState("");
  const setSearch = useDebouncedCallback((v: string) => { if (search) table.getColumn(search)?.setFilterValue(v); }, 300);
  const isFiltered = table.getState().columnFilters.length > 0;

  const [imp, setImp] = React.useState(false);
  function exportCsv() {
    if (io) return exportRows(io, table.getFilteredRowModel().flatRows.map(r => r.original as Row));   // the rows as shown (filters applied), the visible columns
    const cols = table.getVisibleLeafColumns().filter(c => c.id !== "select" && c.id !== "actions");
    const head = cols.map(c => String((c.columnDef.meta as any)?.displayName || c.id));
    const esc = (v: unknown) => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v as string | number | boolean); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [head, ...table.getFilteredRowModel().rows.map(r => cols.map(c => r.getValue(c.id)))].map(l => l.map(esc).join(","));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv" })); a.download = (exportName || "export") + ".csv"; a.click(); URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
        <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center">
          {toolbar}
          {(fields.length > 0 || bs) && <FilterPanel fields={fields} values={pv} onApply={setPv} bs={bs} />}
          {search && <Searchbar type="search" placeholder={searchPlaceholder} value={term} onChange={e => { setTerm(e.target.value); setSearch(e.target.value); }} className="w-full sm:max-w-[250px] sm:[&>input]:h-[30px]" />}
          {isFiltered && <Button variant="ghost" onClick={() => { table.resetColumnFilters(); setTerm(""); }} className="border border-gray-200 px-2 font-semibold text-blue-600 sm:border-none sm:py-1 dark:border-gray-800 dark:text-blue-500">Clear filters</Button>}
        </div>
        <div className="flex items-center gap-2">
          {io && !io.exportOnly && <Button variant="secondary" onClick={() => setImp(true)} className="gap-x-2 px-2 py-1.5 text-sm sm:text-xs"><RiUploadLine className="size-4 shrink-0" aria-hidden="true" />Import</Button>}
          {(exportName || io) && <Button variant="secondary" onClick={exportCsv} className="gap-x-2 px-2 py-1.5 text-sm sm:text-xs"><RiDownloadLine className="size-4 shrink-0" aria-hidden="true" />Export</Button>}
          {imp && io && <ImportDialog io={io} onClose={() => setImp(false)} />}
          <ViewOptions table={table} />
        </div>
      </div>
      <div className="relative overflow-hidden overflow-x-auto">
        <Table>
          <TableHead>
            {table.getHeaderGroups().map(hg => (
              <TableRow key={hg.id} className="border-y border-gray-200 dark:border-gray-800">
                {hg.headers.map(h => <TableHeaderCell key={h.id} className={cx("whitespace-nowrap py-1 text-sm sm:text-xs", (h.column.columnDef.meta as any)?.className)}>{flexRender(h.column.columnDef.header, h.getContext())}</TableHeaderCell>)}
              </TableRow>
            ))}
          </TableHead>
          <TableBody>
            {data === null ? <TableRow><TableCell colSpan={columns.length} className="h-24 text-center text-gray-500">Loading…</TableCell></TableRow>
              : table.getRowModel().rows.length ? table.getRowModel().rows.map(row => (
                <TableRow key={row.id} onClick={onRowClick ? () => onRowClick(row.original) : undefined} className={cx("group select-none hover:bg-gray-50 dark:hover:bg-gray-900", onRowClick && "cursor-pointer", row.depth > 0 && "bg-gray-50/60 dark:bg-gray-900/40")}>
                  {row.getVisibleCells().map(cell => <TableCell key={cell.id} className={cx("relative whitespace-nowrap py-2 text-gray-600 dark:text-gray-400", (cell.column.columnDef.meta as any)?.className)}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}
                </TableRow>))
              : <TableRow><TableCell colSpan={columns.length} className="h-24 text-center">{empty}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <DataTablePagination table={table} pageSize={pageSize} />
    </div>
  );
}
