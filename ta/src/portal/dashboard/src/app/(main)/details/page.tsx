import { columns } from "@/portal/dashboard/src/components/ui/data-table/columns"
import { DataTable } from "@/portal/dashboard/src/components/ui/data-table/DataTable"
import { usage } from "@/portal/dashboard/src/data/data"

export default function Example() {
  return (
    <>
      <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">
        Details
      </h1>
      <div className="mt-4 sm:mt-6 lg:mt-10">
        <DataTable data={usage} columns={columns} />
      </div>
    </>
  )
}
