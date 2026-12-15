// The open page's name as the page title, for pages of a menu group (Catalog, Inventory, Reports…); the group's pages are listed under it in the sidebar.
import { useLocation, useSearchParams } from "react-router";
import { LABELS, groupOf } from "./nav-data";
import { PageTitle } from "@/components/shared/page-title";
import { t } from "@/lib/i18n";

export function GroupTabs() {
  const { pathname } = useLocation(), [sp] = useSearchParams();
  if ((pathname.endsWith("-reports") && sp.get("r")) || sp.get("id")) return null;   // an open report or record draws its own title (its name), as in Foodics
  const g = groupOf(pathname);
  const on = g?.subItems!.find(x => pathname === x.path || pathname.startsWith(x.path + "/"));
  if (!on) return null;
  return <div data-group-title className="contents"><PageTitle title={t(LABELS[on.key])} /></div>;
}
