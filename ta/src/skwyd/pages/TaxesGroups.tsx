import { useState } from "react";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import CrudPage from "../crud/CrudPage";
import { CRUD } from "../crud/configs";
import { SegTabs } from "../ui/SegTabs";

// Taxes & Groups: one page with the taxes and the tax groups. Back office (Foodics): one General / Deleted switch on top,
// then a Taxes section and a Tax Groups section, each with its own Create button and tiles.
export default function TaxesGroups() {
  const bo = document.documentElement.classList.contains("bo");
  const [tab, setTab] = useState("all");
  if (bo) return (
    <>
      <PageBreadcrumb pageTitle="Taxes & Groups" />
      <div className="mb-8"><SegTabs value={tab} onChange={setTab} items={[["all", "General"], ["deleted", "Deleted"]]} /></div>
      <section className="mb-16"><CrudPage cfg={CRUD.taxes} section tabOverride={tab} /></section>
      <hr className="mb-16 border-gray-200 dark:border-gray-800" />
      <section><CrudPage cfg={CRUD["tax-groups"]} section tabOverride={tab} /></section>
    </>
  );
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
