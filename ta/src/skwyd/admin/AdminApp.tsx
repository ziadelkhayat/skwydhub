// Skwyd Hub admin (admin.skwydhub.com) in the portal's TailAdmin look: sign in with email and password (Skwyd Hub admins only),
// then Dashboard, Companies (each company's plan, owner and invoices), Invoices, Price List and Settings. Replaces the old hub.html admin.
import { Callout } from "@/components/tremor/Callout";
import { itemCls } from "@/components/layout/app-layout/sidebar-lib";
import { Label } from "@/components/tremor/Label";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { useTheme } from "@/contexts";
import { sb } from "@/lib/supabase";
import { cx, focusRing } from "@/components/tremor/utils";
import { RiBillLine, RiBuilding2Line, RiDashboardLine, RiMenuLine, RiMore2Fill, RiPriceTag3Line, RiSettings5Line, RiLoader2Fill } from "@remixicon/react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSubMenu, DropdownMenuSubMenuContent, DropdownMenuSubMenuTrigger, DropdownMenuTrigger } from "@/components/tremor/Dropdown";
import { Drawer, DrawerBody, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/tremor/Drawer";
import { Suspense, lazy, useEffect, useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router";
import { Toaster } from "../ui/toast";
import { SkwydLogo } from "@/components/shared/skwyd-logo";
import { ConfirmHost } from "../ui/confirm";
import { toast } from "../ui/toast-lib";
import { AdminCtx, initials, rpc, useAdmin, type Admin, type Overview } from "./data";

const Pages = { dash: lazy(() => import("./pages").then(m => ({ default: m.AdminDashboard }))), cos: lazy(() => import("./pages").then(m => ({ default: m.Companies }))),
  co: lazy(() => import("./pages").then(m => ({ default: m.CompanyPage }))), inv: lazy(() => import("./pages").then(m => ({ default: m.Invoices }))),
  prices: lazy(() => import("./pages").then(m => ({ default: m.Prices }))), settings: lazy(() => import("./pages").then(m => ({ default: m.AdminSettings }))) };
const NAV: [string, string, React.ComponentType<{ className?: string }>][] = [["/", "Summary", RiDashboardLine], ["/companies", "Companies", RiBuilding2Line], ["/invoices", "Invoices", RiBillLine], ["/prices", "Price List", RiPriceTag3Line], ["/settings", "Settings", RiSettings5Line]];
const Spin = () => <div className="flex min-h-[50vh] items-center justify-center"><RiLoader2Fill role="status" aria-label="Loading" className="size-9 shrink-0 animate-spin text-blue-500" /></div>;

export default function AdminApp() {
  const [phase, setPhase] = useState<"boot" | "in" | "out">("boot"), [msg, setMsg] = useState(""), [data, setData] = useState<Overview | null>(null), [view, setView] = useState<any>(null), [me, setMe] = useState({ email: "" });
  const load = async () => { setData(await rpc<Overview>("skwyd_pa_overview")); try { setView(await rpc("skwyd_my_view")); } catch { setView(null); } };
  const boot = () => sb.auth.getSession().then(async ({ data: { session } }) => { if (!session) return setPhase("out");
    let ok = false; try { ok = await rpc<boolean>("skwyd_is_platform_admin"); } catch { /* not an admin */ }
    if (!ok) { await sb.auth.signOut(); setMsg("This account isn't a Skwyd Hub admin."); return setPhase("out"); }
    setMe({ email: session.user.email || "" }); try { await load(); setPhase("in"); } catch (e: any) { setMsg(e.message); setPhase("out"); } });
  useEffect(() => { document.title = "skwyd admin"; void boot(); }, []);
  if (phase === "boot") return <Spin />;
  if (phase === "out" || !data) return <SignIn msg={msg} onIn={() => { setMsg(""); setPhase("boot"); void boot(); }} />;
  const ctx: Admin = { data, view, me, reload: load, signOut: async () => { await sb.auth.signOut(); setData(null); setPhase("out"); } };
  return <AdminCtx.Provider value={ctx}><Shell /><Toaster /><ConfirmHost /></AdminCtx.Provider>;
}

function SignIn({ msg, onIn }: { msg: string; onIn: () => void }) {
  const [em, setEm] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState(msg), [busy, setBusy] = useState(false);
  return <div className="flex min-h-dvh items-center justify-center bg-white p-6 dark:bg-gray-950">
    <form className="w-full max-w-sm" onSubmit={async e => { e.preventDefault(); setBusy(true); setErr("");
      const { error } = await sb.auth.signInWithPassword({ email: em.trim(), password: pw }); setBusy(false); if (error) return setErr("Wrong email or password."); onIn(); }}>
      <div className="mb-6"><div className="mb-6"><SkwydLogo label="admin" /></div>
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-50">Skwyd Hub Admin</h1><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Sign in with your admin email and password.</p></div>
      <div className="space-y-4">
        <div><Label htmlFor="ae" className="mb-1.5 block text-sm font-medium text-gray-900 dark:text-gray-50">Email <span className="text-red-600 dark:text-red-500">*</span></Label><Input id="ae" type="email" autoComplete="username" required value={em} onChange={e => setEm(e.target.value)} /></div>
        <div><Label htmlFor="ap" className="mb-1.5 block text-sm font-medium text-gray-900 dark:text-gray-50">Password <span className="text-red-600 dark:text-red-500">*</span></Label><Input id="ap" type="password" autoComplete="current-password" required value={pw} onChange={e => setPw(e.target.value)} /></div>
        {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}
        <Button type="submit" className="h-9 w-full" disabled={busy}>{busy ? "Signing in…" : "Sign In"}</Button>
      </div></form></div>;
}

function Shell() {
  const { me, view, reload, signOut } = useAdmin(), { pathname } = useLocation(), [open, setOpen] = useState(false);
  const [pathSeen, setPathSeen] = useState(pathname);
  if (pathname !== pathSeen) { setPathSeen(pathname); setOpen(false); }   // another page: the menu closes
  // the same layout as the portal (Tremor's dashboard template): a white menu with the user at the bottom
  const navOf = (sm?: boolean) => <nav aria-label="Main" className="flex flex-1 flex-col"><ul role="list" className="space-y-0.5">{NAV.map(([to, t, I]) => <li key={to}><NavLink to={to} end={to === "/"} className={({ isActive }) => itemCls(isActive || (to === "/companies" && pathname === "/company"), sm)} title={sm ? t : undefined} aria-label={sm ? t : undefined}><I className={sm ? "size-5 shrink-0" : "size-4 shrink-0"} aria-hidden="true" />{sm ? null : t}</NavLink></li>)}</ul></nav>;
  const brand = <div className="flex justify-center px-2 pt-1"><SkwydLogo stacked label="admin" markClass="h-12 w-10" wordClass="h-9 w-auto" /></div>;
  const user = (top?: boolean) => <DropdownMenu><DropdownMenuTrigger aria-label="User settings" className={cx("outline-none", cx("group flex items-center rounded-md text-sm font-medium text-gray-900 hover:bg-gray-100 data-[state=open]:bg-gray-100 dark:text-gray-50 hover:dark:bg-gray-400/10 data-[state=open]:dark:bg-gray-400/10", top ? "gap-3 p-1.5 pr-2" : "w-full justify-between p-2", focusRing))}>
      <span className="flex min-w-0 items-center gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-xs text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300" aria-hidden="true">{initials(me.email)}</span><span className="truncate">{me.email}</span></span>
      <RiMore2Fill className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="sm:!min-w-[calc(var(--radix-dropdown-menu-trigger-width))]"><ThemeItems /><DropdownMenuSeparator /><DropdownMenuItem onSelect={signOut}>Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
  return <div className="min-h-dvh bg-white dark:bg-gray-950">
    <nav className="hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-72 lg:flex-col"><aside className="flex grow flex-col gap-y-6 overflow-y-auto border-r border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-950">{brand}{navOf()}<div className="mt-auto">{user()}</div></aside></nav>
    <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-gray-200 bg-white px-2 shadow-sm sm:px-4 lg:hidden dark:border-gray-800 dark:bg-gray-950">
      {/* as in the portal: the menu button on the left, and the menu opens from the left */}
      <div className="flex items-center gap-1">
        <Drawer open={open} onOpenChange={setOpen}><DrawerTrigger aria-label="Open menu" className={cx("rounded-md p-2 text-gray-700 hover:bg-gray-100 dark:text-gray-300", focusRing)}><RiMenuLine className="size-6" /></DrawerTrigger>
          <DrawerContent side="left" aria-describedby={undefined}><DrawerHeader><DrawerTitle><span className="sr-only">Skwyd Hub Admin</span><SkwydLogo label="admin" markClass="h-8 w-7" wordClass="h-9 w-auto" /></DrawerTitle></DrawerHeader><DrawerBody className="flex flex-col">{navOf()}</DrawerBody><div className="mt-auto pt-4">{user()}</div></DrawerContent></Drawer>
        <SkwydLogo label="admin" markClass="h-8 w-7" wordClass="h-9 w-auto" />
      </div>
    </div>
    <main className="min-w-0 lg:pl-72"><div>
      <div className="mx-auto w-full max-w-(--breakpoint-2xl) p-4 sm:px-6 sm:pt-8 sm:pb-10 lg:px-10 lg:pt-2">
      {view && <Callout className="mb-6" title={`Viewing ${view.name} in the portal`}>
        <div className="flex flex-wrap items-center gap-2"><Button asChild variant="secondary" className="gap-2"><a href="https://dev.portal.skwydhub.com/" target="_blank" rel="noreferrer">Open</a></Button>
        <Button variant="secondary" type="button" onClick={async () => { try { await rpc("skwyd_stop_view"); await reload(); } catch (e: any) { toast(e.message, "error"); } }}>Stop Viewing</Button></div></Callout>}
      <Suspense fallback={<Spin />}><Routes>
        <Route index element={<Pages.dash />} /><Route path="/companies" element={<Pages.cos />} /><Route path="/company" element={<Pages.co />} />
        <Route path="/invoices" element={<Pages.inv />} /><Route path="/prices" element={<Pages.prices />} /><Route path="/settings" element={<Pages.settings />} />
        <Route path="*" element={<Pages.dash />} /></Routes></Suspense></div></div></main>
  </div>;
}

function ThemeItems() {
  const { themeMode, setThemeMode } = useTheme();
  return <DropdownMenuSubMenu><DropdownMenuSubMenuTrigger>Theme</DropdownMenuSubMenuTrigger><DropdownMenuSubMenuContent><DropdownMenuRadioGroup value={themeMode} onValueChange={v => setThemeMode(v as any)}>
    <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem><DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem><DropdownMenuRadioItem value="auto">System</DropdownMenuRadioItem>
  </DropdownMenuRadioGroup></DropdownMenuSubMenuContent></DropdownMenuSubMenu>;
}
