// The app frame: the Tremor Dashboard template's sidebar (lg+) and top bar with a drawer (smaller screens),
// with Skwyd's pages, the business on top and the signed-in person at the bottom.
import type { ComponentType, ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { useTheme } from "next-themes";
import {
  RiArchive2Line, RiCustomerService2Line, RiMegaphoneLine, RiStore2Line, RiBarChartBoxLine, RiBookOpenLine, RiComputerLine, RiGroupLine, RiHome2Line, RiLayoutGridLine, RiLogoutBoxRLine,
  RiMenuLine, RiMoonLine, RiMore2Fill, RiSettings5Line, RiShoppingBag3Line, RiSunLine, RiGlobalLine, RiApps2Line, RiTeamLine, RiCalendarEventLine, RiUserLine, RiBankCardLine,
} from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/portal/dashboard/src/components/Drawer";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuSubMenu, DropdownMenuSubMenuContent, DropdownMenuSubMenuTrigger, DropdownMenuTrigger,
} from "@/portal/dashboard/src/components/Dropdown";
import { cx, focusRing } from "@/portal/dashboard/src/lib/utils";
import { useBiz } from "./lib";

type Item = { name: string; href: string; icon: ComponentType<{ className?: string }>; match?: string };
const NAV: { title?: string; items: Item[] }[] = [
  { items: [
    { name: "Summary", href: "/", icon: RiHome2Line },
    { name: "Reports", href: "/reports", icon: RiBarChartBoxLine, match: "/reports" },
    { name: "Orders", href: "/orders", icon: RiShoppingBag3Line },
    { name: "Call center", href: "/call-center", icon: RiCustomerService2Line, match: "/call-center" },
  ] },
  { title: "Menu", items: [
    { name: "Catalog", href: "/catalog/items", icon: RiBookOpenLine, match: "/catalog" },
    { name: "Sales channels", href: "/channels", icon: RiStore2Line, match: "/channels" },
    { name: "Web ordering", href: "/web-ordering", icon: RiGlobalLine },
    { name: "Marketplace", href: "/marketplace", icon: RiApps2Line },
    { name: "Inventory", href: "/inventory/items", icon: RiArchive2Line, match: "/inventory" },
  ] },
  { title: "Business", items: [
    { name: "Customers", href: "/customers", icon: RiGroupLine },
    { name: "Reservations", href: "/reservations", icon: RiCalendarEventLine },
    { name: "Team", href: "/team/time-clock", icon: RiTeamLine, match: "/team" },
    { name: "Marketing", href: "/marketing/promotions", icon: RiMegaphoneLine, match: "/marketing" },
    { name: "Settings", href: "/settings/general", icon: RiSettings5Line, match: "/settings" },
  ] },
  { title: "Tremor templates", items: [
    { name: "All templates", href: "/templates", icon: RiLayoutGridLine },
  ] },
];

const isOn = (path: string, it: Item) => it.href === "/" ? path === "/" : path === it.href || path.startsWith((it.match || it.href) + "/") || path === (it.match || it.href);
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?";

function NavList({ mobile, wrap }: { mobile?: boolean; wrap?: (el: ReactNode) => ReactNode }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="core navigation links" className="flex flex-1 flex-col space-y-8">
      {NAV.map((g, i) => (
        <div key={i}>
          {g.title && <span className="text-xs font-medium leading-6 text-gray-500">{g.title}</span>}
          <ul role="list" className={mobile ? "space-y-1.5" : "space-y-0.5"}>
            {g.items.map(it => {
              const on = isOn(pathname, it);
              const link = (
                <Link to={it.href} aria-current={on ? "page" : undefined}
                  className={cx(on ? "text-blue-600 dark:text-blue-400" : "text-gray-700 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-50",
                    "flex items-center gap-x-2.5 rounded-md px-2 py-1.5 font-medium transition hover:bg-gray-100 dark:hover:bg-gray-900", mobile ? "text-base sm:text-sm" : "text-sm", focusRing)}>
                  <it.icon className={cx("shrink-0", mobile ? "size-5" : "size-4")} aria-hidden="true" />{it.name}
                </Link>
              );
              return <li key={it.href}>{wrap ? wrap(link) : link}</li>;
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Business() {
  const { co } = useBiz(), name = String(co.name || co.legalName || "Your business");
  return (
    <div className="flex w-full items-center gap-x-2.5 rounded-md border border-gray-300 bg-white p-2 text-sm shadow-xs dark:border-gray-800 dark:bg-gray-950">
      <span className="flex aspect-square size-8 items-center justify-center rounded-sm bg-blue-600 p-2 text-xs font-medium text-white dark:bg-blue-500" aria-hidden="true">{initials(name)}</span>
      <div className="truncate">
        <p className="truncate whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-50">{name}</p>
        <p className="whitespace-nowrap text-left text-xs text-gray-700 dark:text-gray-300">{co.accountNo ? "Account " + co.accountNo : "Skwyd Hub"}</p>
      </div>
    </div>
  );
}

function UserMenu({ children, align = "start" }: { children: ReactNode; align?: "start" | "end" }) {
  const { staff, signOut } = useAuth(), { theme, setTheme } = useTheme(), nav = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        <DropdownMenuLabel>{staff?.email || staff?.phone || staff?.name}</DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuSubMenu>
            <DropdownMenuSubMenuTrigger>Theme</DropdownMenuSubMenuTrigger>
            <DropdownMenuSubMenuContent>
              <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
                <DropdownMenuRadioItem aria-label="Switch to Light Mode" value="light" iconType="check"><RiSunLine className="size-4 shrink-0" aria-hidden="true" />Light</DropdownMenuRadioItem>
                <DropdownMenuRadioItem aria-label="Switch to Dark Mode" value="dark" iconType="check"><RiMoonLine className="size-4 shrink-0" aria-hidden="true" />Dark</DropdownMenuRadioItem>
                <DropdownMenuRadioItem aria-label="Switch to System Mode" value="system" iconType="check"><RiComputerLine className="size-4 shrink-0" aria-hidden="true" />System</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubMenuContent>
          </DropdownMenuSubMenu>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => { void nav("/account"); }}><RiUserLine className="size-4 shrink-0" aria-hidden="true" />Account</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => { void nav("/subscription"); }}><RiBankCardLine className="size-4 shrink-0" aria-hidden="true" />Subscription</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void signOut()}><RiLogoutBoxRLine className="size-4 shrink-0" aria-hidden="true" />Sign out</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Me({ compact }: { compact?: boolean }) {
  const { staff } = useAuth(), name = staff?.name || "Me";
  const badge = <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-xs text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300" aria-hidden="true">{initials(name)}</span>;
  if (compact) return <UserMenu align="end"><Button aria-label="User settings" variant="ghost" className={cx(focusRing, "group flex items-center rounded-md p-1 text-sm font-medium text-gray-900 hover:bg-gray-100 data-[state=open]:bg-gray-100 dark:hover:bg-gray-400/10 dark:data-[state=open]:bg-gray-400/10")}>{badge}</Button></UserMenu>;
  return (
    <UserMenu>
      <Button aria-label="User settings" variant="ghost" className={cx(focusRing, "group flex w-full items-center justify-between rounded-md p-2 text-sm font-medium text-gray-900 hover:bg-gray-100 data-[state=open]:bg-gray-100 dark:text-gray-50 dark:hover:bg-gray-400/10 dark:data-[state=open]:bg-gray-400/10")}>
        <span className="flex items-center gap-3">{badge}<span className="truncate">{name}</span></span>
        <RiMore2Fill className="size-4 shrink-0 text-gray-500 group-hover:text-gray-700 dark:group-hover:text-gray-400" aria-hidden="true" />
      </Button>
    </UserMenu>
  );
}

export default function Frame() {
  const { co } = useBiz();
  return (
    <div className="font-inter min-h-dvh overflow-y-scroll scroll-auto antialiased selection:bg-blue-100 selection:text-blue-700 dark:bg-gray-950">
      <div className="mx-auto max-w-(--breakpoint-2xl)">
        {/* sidebar (lg+) */}
        <nav className="hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-72 lg:flex-col">
          <aside className="flex grow flex-col gap-y-6 overflow-y-auto border-r border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-950">
            <Business />
            <NavList />
            <div className="mt-auto"><Me /></div>
          </aside>
        </nav>
        {/* top bar (xs-lg) */}
        <div className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-2 shadow-xs sm:gap-x-6 sm:px-4 lg:hidden dark:border-gray-800 dark:bg-gray-950">
          <div className="min-w-0 flex-1"><Business /></div>
          <div className="flex items-center gap-1 sm:gap-2">
            <Me compact />
            <Drawer>
              <DrawerTrigger asChild>
                <Button variant="ghost" aria-label="open sidebar" className="group flex items-center rounded-md p-2 text-sm font-medium hover:bg-gray-100 data-[state=open]:bg-gray-100 data-[state=open]:bg-gray-400/10 dark:hover:bg-gray-400/10">
                  <RiMenuLine className="size-6 shrink-0 sm:size-5" aria-hidden="true" />
                </Button>
              </DrawerTrigger>
              <DrawerContent className="left-2 right-auto w-[85vw] max-w-sm max-sm:inset-x-auto max-sm:left-2 sm:left-2 sm:right-auto data-[state=closed]:animate-menuOut data-[state=open]:animate-menuIn">
                <DrawerHeader><DrawerTitle>{String(co.name || "Skwyd Hub")}</DrawerTitle></DrawerHeader>
                <DrawerBody><NavList mobile wrap={el => <DrawerClose asChild>{el}</DrawerClose>} /></DrawerBody>
              </DrawerContent>
            </Drawer>
          </div>
        </div>
        <main className="lg:pl-72">
          <div className="p-4 sm:px-6 sm:pb-10 sm:pt-10 lg:px-10 lg:pt-7"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
