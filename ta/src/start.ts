import { base as siteBase } from "@/lib/base";
import { usesPaths } from "@/lib/route";
import { ALL_ROUTES } from "./paths";

// The back office and admin site, shared by the Vite entry (main.tsx) and the Next.js one (backoffice/).
// start() runs once in the browser before the first render.
let ADMIN = false;
/** the Skwyd Hub admin site (not a business's back office): set by start() */
export const isAdmin = () => ADMIN;
export function start() {
  // admin.skwydhub.com (and dev.admin) opens the Skwyd Hub admin instead of a business's back office
  // ?admin=1 opens the admin on any address (e.g. a test copy of the site), ?admin=0 goes back to the portal
  const p = new URLSearchParams(location.search).get("admin");
  try { if (p === "1") localStorage.setItem("skwydAdmin", "1"); else if (p === "0") localStorage.removeItem("skwydAdmin"); } catch { /* private mode */ }
  ADMIN = /^(dev\.)?admin\./.test(location.hostname) || localStorage.getItem("skwydAdmin") === "1";
  // the admin site gets its own home-screen icon (skwyd admin)
  if (ADMIN) (document.getElementById("touchIcon") || document.querySelector("link[rel=apple-touch-icon]"))?.setAttribute("href", siteBase() + "admin-icon-180.png");

  // addresses from the previous portal keep working: /orders, /items/prd_x, #orders… open the same page here (#/orders, #/item?id=prd_x)
  const URL_IN: Record<string, string> = { items: "products", products: "inv-items", employees: "users", dashboard: "", company: "account", settings: "brands", tables: "branches" };
  const DETAIL: Record<string, string> = { products: "item", users: "employee", brands: "brand", branches: "store", suppliers: "supplier", "inv-items": "inv-item", warehouses: "warehouse", "modifier-options": "option" };
  const to = (path: string, search: string) => { const [a, id] = path.replace(/^\/+|\/+$/g, "").split("/"); if (!a) return "/"; const r = a in URL_IN ? URL_IN[a] : a;
    if (id && DETAIL[r]) return "/" + DETAIL[r] + "?id=" + encodeURIComponent(decodeURIComponent(id)); return "/" + r + (search || ""); };
  const { pathname, search, hash } = location, base = siteBase().replace(/\/$/, "");
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  const auth = /^#(access_token|error|type)=/.test(hash);   // a sign-in link from Supabase: left for the sign-in to read
  if (usesPaths()) {   // real addresses (Next.js): #/orders (links in emails, bookmarks of the Vite site) and #orders open /orders
    const h = !auth && /^#\/?[a-z]/i.test(hash) ? hash.replace(/^#\/?/, "") : null;
    const [p, q] = h !== null ? [h.split("?")[0], h.includes("?") ? "?" + h.split("?").slice(1).join("?") : ""] : [rest, search];
    // the back office's own pages keep their address (/products is a page here, and also the previous portal's inventory items)
    const own = h === null && ALL_ROUTES.includes(p.replace(/^\/+|\/+$/g, ""));
    const want = own ? pathname + search : base + to(p, q);
    // a full load of the right address: Next.js has already picked the page for this one
    if (want !== pathname + search + (h !== null ? hash : "") && !/\.[a-z0-9]+$/i.test(p)) location.replace(want + (h !== null ? "" : hash));
    return;
  }
  if (rest && rest !== "/" && !/\.[a-z0-9]+$/i.test(rest) && !hash.startsWith("#/")) { history.replaceState(null, "", (base || "") + "/#" + to(rest, search)); return; }
  if (!auth && /^#[a-z]/i.test(hash)) history.replaceState(null, "", location.pathname + location.search + "#" + to(hash.slice(1).split("?")[0], hash.includes("?") ? "?" + hash.split("?")[1] : ""));
}

