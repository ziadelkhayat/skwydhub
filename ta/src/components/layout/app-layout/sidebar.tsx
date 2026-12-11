import { SkwydLogo } from "@/components/shared/skwyd-logo";
// Tremor dashboard template navigation: fixed sidebar on large screens, a top bar with a drawer on phones and tablets.
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { RiMenuLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Drawer, DrawerBody, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/tremor/Drawer";
import { cx, focusRing } from "@/components/tremor/utils";
import { useAccess } from "@/lib/access";
import { LABELS, SECTIONS, type NavItem } from "./nav-data";
import { UserMenu } from "./user-menu";

const isOn = (pathname: string, path?: string) => !!path && (path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(path + "/"));
const groupOn = (pathname: string, it: NavItem) => it.subItems?.some(s => isOn(pathname, s.path)) ?? false;

function useSections() {
  const { canOpen } = useAccess();
  return SECTIONS.map(sec => ({
    ...sec,
    items: sec.items.map(it => it.subItems ? { ...it, subItems: it.subItems.filter(x => canOpen(x.path)) } : it).filter(it => it.subItems ? it.subItems.length > 0 : canOpen(it.path || "/")),
  })).filter(sec => sec.items.length > 0);
}

// as in Tremor's dashboard template: the open page in blue (the same blue as the active tab), the others grey with a light hover
export const itemCls = (on: boolean, small?: boolean) => cx(
  on ? "text-blue-500 dark:text-blue-500" : "text-gray-700 hover:text-gray-900 dark:text-gray-400 hover:dark:text-gray-50",
  "flex items-center gap-x-2.5 rounded-md px-2 py-1.5 text-sm font-medium transition hover:bg-gray-100 hover:dark:bg-gray-900", small ? "justify-center" : "",
  focusRing,
);
function NavList({ onGo, small }: { onGo?: () => void; small?: boolean }) {
  const { pathname } = useLocation();
  const sections = useSections();
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col">
      {sections.map(sec => (
        <div key={sec.label} className="mt-3 first:mt-0">
          {small ? <div className="mx-auto mb-2 h-px w-6 bg-gray-200 dark:bg-gray-800" aria-hidden="true" /> : <div className="px-2 text-xs leading-6 font-medium text-gray-500">{sec.label}</div>}
          <ul role="list" className="space-y-0.5">
            {sec.items.map(it => {
              const Icon = it.icon;
              // a group is one link (to its first page); its pages show as tabs on top of the page
              const to = it.subItems ? it.subItems[0].path : it.path!, on = it.subItems ? groupOn(pathname, it) : isOn(pathname, it.path);
              return <li key={it.key}><Link to={to} onClick={onGo} className={itemCls(on, small)} data-nav-on={on || undefined} title={small ? LABELS[it.key] : undefined} aria-label={small ? LABELS[it.key] : undefined}><Icon className={small ? "size-5 shrink-0" : "size-4 shrink-0"} aria-hidden="true" />{small ? null : LABELS[it.key]}</Link></li>;
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AppSidebar() {
  const [mobile, setMobile] = useState(false);
  return (
    <>
      {/* sidebar (lg+), as in Tremor's dashboard template: a white menu with a line on its right, the user at the bottom */}
      <nav className="hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-72 lg:flex-col">
        <aside className="flex grow flex-col gap-y-6 overflow-y-auto border-r border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-950">
          <Link to="/" aria-label="Skwyd Hub" className={cx("flex items-center justify-center pt-1", focusRing)}><SkwydLogo stacked markClass="h-12 w-10" wordClass="h-9 w-auto" /></Link>
          <NavList />
          <div className="mt-auto"><UserMenu /></div>
        </aside>
      </nav>
      {/* top bar (below lg): the menu button and logo on the left, the account on the right; the menu opens from the left */}
      <div className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-x-2 border-b border-gray-200 bg-white px-2 sm:px-4 lg:hidden dark:border-gray-800 dark:bg-gray-950">
        <div className="flex items-center gap-1">
          <Drawer open={mobile} onOpenChange={setMobile}>
            <DrawerTrigger asChild><Button variant="ghost" aria-label="Open menu" className="p-2"><RiMenuLine className="size-6 shrink-0 sm:size-5" aria-hidden="true" /></Button></DrawerTrigger>
            <DrawerContent className="sm:max-w-lg">
              <DrawerHeader><DrawerTitle><span className="sr-only">Skwyd Hub</span><SkwydLogo stacked markClass="h-11 w-9" wordClass="h-8 w-auto" /></DrawerTitle></DrawerHeader>
              <DrawerBody><NavList onGo={() => setMobile(false)} /></DrawerBody>
            </DrawerContent>
          </Drawer>
          <Link to="/" aria-label="Skwyd Hub" className="px-1"><SkwydLogo markClass="h-8 w-7" wordClass="h-9 w-auto" /></Link>
        </div>
        <UserMenu compact />
      </div>
    </>
  );
}
