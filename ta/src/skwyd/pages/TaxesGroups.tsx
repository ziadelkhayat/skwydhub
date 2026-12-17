import CrudPage from "../crud/CrudPage";
import { CRUD } from "../crud/configs";
// Taxes & Groups: one page with the taxes and the tax groups, each with its own list.
export default function TaxesGroups() {
  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-4 text-base font-semibold text-gray-900 sm:text-lg dark:text-gray-50">Taxes</h2>
        <CrudPage cfg={CRUD.taxes} />
      </section>
      <section>
        <h2 className="mb-4 text-base font-semibold text-gray-900 sm:text-lg dark:text-gray-50">Tax Groups</h2>
        <CrudPage cfg={CRUD["tax-groups"]} />
      </section>
    </div>
  );
}
