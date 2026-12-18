// The call center order screen (#/call-center-order): the existing order-taking screen, unchanged, with the styles and
// helpers it was built with (index.css, toasts, confirmations, access check), like the POS keeps its own. It opens from the
// portal's Call center board; any other address in this window goes back to the portal.
import { Suspense, useEffect } from "react";
import { HashRouter, Route, Routes, useLocation } from "react-router";
import { RiLoader2Fill } from "@remixicon/react";
import { ThemeProvider } from "@/contexts";
import { AuthProvider } from "@/lib/auth";
import { useAuth } from "@/lib/auth-context";
import { Blocked, Locked } from "@/lib/access";
import { useAccess, useSub } from "@/lib/access-lib";
import { useBoLang } from "@/lib/use-bo-lang";
import { ConfirmHost } from "@/skwyd/ui/confirm";
import { Toaster } from "@/skwyd/ui/toast";
import { CallCenterOrderPage } from "@/skwyd/pages/CallCenterOrder";
import "./index.css";

const Spin = () => <div className="flex min-h-dvh items-center justify-center bg-white dark:bg-gray-900"><RiLoader2Fill role="status" aria-label="Loading" className="size-10 shrink-0 animate-spin text-blue-500" /></div>;
/** leaves this window's screen for the portal: the entry picks the portal for any other address */
function ToPortal() { useEffect(() => { if (location.hash.startsWith("#/call-center-order")) location.hash = "#/"; location.reload(); }, []); return <Spin />; }

function Screen() {
  const { pathname } = useLocation(), acc = useAccess(), lang = useBoLang(pathname);
  return <div key={lang} className="min-h-dvh bg-gray-50 p-3 md:p-4 dark:bg-gray-900">{!acc.ready ? null : acc.canOpen(pathname) ? <CallCenterOrderPage /> : <Blocked path={pathname} />}</div>;
}
function Inner() {
  const { staff, loading } = useAuth(), sub = useSub();
  if (loading) return <Spin />;
  if (!staff) return <ToPortal />;   // signing in happens on the portal
  if (!staff.viewAs && (staff.locked || sub?.state === "locked")) return <Locked />;
  return (
    <>
      <Routes><Route path="/call-center-order" element={<Screen />} /><Route path="*" element={<ToPortal />} /></Routes>
      <Toaster /><ConfirmHost />
    </>
  );
}

export default function CcRoot() {
  return <HashRouter><ThemeProvider><AuthProvider><Suspense fallback={<Spin />}><Inner /></Suspense></AuthProvider></ThemeProvider></HashRouter>;
}
