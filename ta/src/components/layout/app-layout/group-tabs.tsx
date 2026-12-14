// The open page's name as the page title, for pages of a menu group (Catalog, Inventory, Reports…); the group's pages are listed under it in the sidebar.
import { useLocation } from "react-router";
import { LABELS, groupOf } from "./nav-data";
import { t } from "@/lib/i18n";

export function GroupTabs() {
  const { pathname } = useLocation();
  const g = groupOf(pathname);
  const on = g?.subItems!.find(x => pathname === x.path || pathname.startsWith(x.path + "/"));
  if (!on) return null;
  return <h1 className="mb-6 text-lg font-semibold break-words text-gray-900 sm:text-xl dark:text-gray-50">{t(LABELS[on.key])}</h1>;
}
