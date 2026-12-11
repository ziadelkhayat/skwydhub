import { TAB_SCROLL } from "../ui/Section";
import { TabNavigation, TabNavigationLink } from "@/components/tremor/TabNavigation";
// Catalog → Modifiers: Modifier Groups and Modifier Options on one page, as two tabs (?view=options for the options).
import { Navigate, useLocation, useSearchParams } from "react-router";
import CrudPage from "../crud/CrudPage";
import { CRUD } from "../crud/configs";

export default function ModifiersPage() {
  const [sp, setSp] = useSearchParams(), v = sp.get("view") === "options" ? "options" : "groups";
  return (
    <>
      <TabNavigation className={TAB_SCROLL + " mb-6"}>
        {([["groups", "Modifier Groups"], ["options", "Modifier Options"]] as const).map(([k, l]) => <TabNavigationLink key={k} asChild active={v === k}><button type="button" onClick={() => setSp(k === "options" ? { view: "options" } : {})}>{l}</button></TabNavigationLink>)}
      </TabNavigation>
      {v === "options" ? <CrudPage key="options" cfg={CRUD["modifier-options"]} /> : <CrudPage key="groups" cfg={CRUD.modifiers} />}
    </>
  );
}

/** the old Modifier Options address opens the Options tab (keeps ?mod=) */
export function ToOptions() {
  const { search } = useLocation();
  return <Navigate to={"/modifiers?view=options" + (search ? "&" + search.slice(1) : "")} replace />;
}
