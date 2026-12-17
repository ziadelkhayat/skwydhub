import { base } from "@/lib/base";

// How the back office's pages are addressed. The Vite build uses hash routes (portal.skwydhub.com/#/orders); the Next.js build
// (backoffice/) uses real addresses under its base path (/next/orders), and turns this on with pathRoutes() before the first
// render. Code that reads or builds a page's address goes through here, so it works in both.
let PATHS = false;
/** use real addresses (the Next.js entry, before the first render) */
export const pathRoutes = () => { PATHS = true; };
export const usesPaths = () => PATHS;
/** the base path without the trailing "/" ("" at the site's root, "/next" under Next.js) */
export const prefix = () => base().replace(/\/$/, "");
/** the open back-office page with its query, e.g. "/orders?id=ord_1" */
export const here = () => PATHS ? (location.pathname.slice(prefix().length).replace(/\/$/, "") || "/") + location.search
  : location.hash.replace(/^#/, "") || "/";
/** the address of a back-office page, for a link or a new window */
export const pageHref = (p: string) => { const to = p.startsWith("/") ? p : "/" + p;
  return PATHS ? prefix() + to : location.pathname + location.search + "#" + to; };
/** open a page in this window (no reload); react-router follows the change */
export function go(p: string) {
  const to = p.startsWith("/") ? p : "/" + p;
  if (!PATHS) { location.hash = to; return; }
  history.pushState(null, "", prefix() + to);
  dispatchEvent(new PopStateEvent("popstate"));
}
