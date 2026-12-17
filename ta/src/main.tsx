import { createRoot } from "react-dom/client";
import { Root } from "./root";
import { start } from "./start";
import "./index.css";

// the Vite entry (index.html); the Next.js one is backoffice/src/app/[[...slug]]/backoffice.tsx
start();

// after an update, a page left open may ask for a page file the new version replaced: load the new version once
addEventListener("vite:preloadError", e => { e.preventDefault(); if (sessionStorage.getItem("skwyd-reloaded") !== "1") { sessionStorage.setItem("skwyd-reloaded", "1"); location.reload(); } });
setTimeout(() => sessionStorage.removeItem("skwyd-reloaded"), 10000);

createRoot(document.getElementById("root")!).render(<Root />);
