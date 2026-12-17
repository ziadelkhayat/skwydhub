// The Skwyd Hub admin site (admin.skwydhub.com, or ?admin=1): unchanged by the portal rebuild, with its own styles
import { Suspense } from "react";
import { HashRouter } from "react-router";
import { ThemeProvider } from "@/contexts";
import { AdminApp } from "./admin-lazy";
import "./index.css";

document.getElementById("touchIcon")?.setAttribute("href", "/admin-icon-180.png");
document.body.classList.add("relative", "dark:bg-gray-900");   // as the admin had it on <body>

export default function AdminRoot() {
  return <HashRouter><ThemeProvider><Suspense fallback={null}><AdminApp /></Suspense></ThemeProvider></HashRouter>;
}
