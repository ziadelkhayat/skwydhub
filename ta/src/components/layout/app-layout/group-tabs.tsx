// The open page's name as the page title, for pages of a menu group (Catalog, Inventory, Reports…); the group's pages are listed under it in the sidebar.
import { useLocation } from "react-router";
import { LABELS, groupOf } from "./nav-data";
import { PageTitle } from "@/components/shared/page-title";

export function GroupTabs() {
  const { pathname } = useLocation();
  const g = groupOf(pathname);
  const on = g?.subItems!.find(x => pathname === x.path || pathname.startsWith(x.path + "/"));
  if (!on) return null;
  return <PageTitle title={LABELS[on.key]} />;
}
