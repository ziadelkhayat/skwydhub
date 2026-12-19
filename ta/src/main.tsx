import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/quicksand";   // the font of the whole system (Quicksand), kept with the app so it also works offline

// admin.skwydhub.com (and dev.admin) opens the Skwyd Hub admin; ?admin=1 opens it on any address, ?admin=0 goes back to the portal
(() => { const p = new URLSearchParams(location.search).get("admin"); try { if (p === "1") localStorage.setItem("skwydAdmin", "1"); else if (p === "0") localStorage.removeItem("skwydAdmin"); } catch { /* private mode */ } })();
let stored = false; try { stored = localStorage.getItem("skwydAdmin") === "1"; } catch { /* private mode */ }
const ADMIN = /^(dev\.)?admin\./.test(location.hostname) || stored;

// each side loads only its own code and styles
// the call center order screen is part of the portal now (/call-center/order); an old address still opens it
if (!ADMIN && location.hash.startsWith("#/call-center-order")) location.replace(location.pathname + location.search + location.hash.replace("#/call-center-order", "#/call-center/order"));
// oxlint-disable-next-line react/only-export-components -- the entry file exports nothing
const Root = lazy(() => (ADMIN ? import("./admin-root") : import("./portal/main-root")));

// after an update, a page left open may ask for a page file the new version replaced: load the new version once
addEventListener("vite:preloadError", e => { e.preventDefault(); if (sessionStorage.getItem("skwyd-reloaded") !== "1") { sessionStorage.setItem("skwyd-reloaded", "1"); location.reload(); } });
setTimeout(() => sessionStorage.removeItem("skwyd-reloaded"), 10000);

createRoot(document.getElementById("root")!).render(<StrictMode><Suspense fallback={null}><Root /></Suspense></StrictMode>);
