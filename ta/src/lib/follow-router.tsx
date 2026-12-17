import { useMemo, type ReactNode } from "react";
import { createPath, Router, type Navigator, type To } from "react-router";
import { prefix } from "./route";

// react-router following another router (Next.js's, in backoffice/): it shows the address that router has, and every link,
// <Navigate> and navigate() of the shared pages goes through that router's push and replace. So Next.js picks the page for each
// address (its own pages, or the ones still in PageRoutes), while the pages keep using react-router as they do in Vite.
const path = (to: To) => typeof to === "string" ? to : createPath(to);
export function FollowRouter({ pathname, search, push, replace, children }: {
  pathname: string; search: string; push: (p: string) => void; replace: (p: string) => void; children: ReactNode;
}) {
  const navigator = useMemo<Navigator>(() => ({
    createHref: to => prefix() + path(to),   // a link's address, with the base path (/next/orders)
    push: to => push(path(to)),
    replace: to => replace(path(to)),
    go: n => history.go(n),
  }), [push, replace]);
  const location = useMemo(() => ({ pathname, search, hash: "", state: null, key: pathname + search }), [pathname, search]);
  return <Router location={location} navigator={navigator}>{children}</Router>;
}
