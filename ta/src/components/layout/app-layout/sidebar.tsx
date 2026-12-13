import { SkwydLogo } from "@/components/shared/skwyd-logo";
// Tremor dashboard template navigation: fixed sidebar on large screens, a top bar with a drawer on phones and tablets.
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { RiMenuLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Drawer, DrawerBody, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/tremor/Drawer";
import { cx, focusRing } from "@/components/tremor/utils";
import { useAccess } from "@/lib/access-lib";
import { LABELS, SECTIONS, type NavItem } from "./nav-data";
import { UserMenu } from "./user-menu";
import { itemCls } from "./sidebar-lib";

const isOn = (pathname: string, path?: string) => !!path && (path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(path + "/"));
const groupOn = (pathname: string, it: NavItem) => it.subItems?.some(s => isOn(pathname, s.path)) ?? false;

function useSections() {
  const { canOpen } = useAccess();
  return SECTIONS.map(sec => ({
    ...sec,
    items: sec.items.map(it => it.subItems ? { ...it, subItems: it.subItems.filter(x => canOpen(x.path)) } : it).filter(it => it.subItems ? it.subItems.length > 0 : canOpen(it.path || "/")),
  })).filter(sec => sec.items.length > 0);
}

function NavList({ onGo, small }: { onGo?: () => void; small?: boolean }) {
  const { pathname } = useLocation();
  const sections = useSections();
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col">
      {sections.map(sec => (
        <div key={sec.label} aria-label={sec.label} className={small ? "mt-3 first:mt-0" : "mt-0.5 first:mt-0"}>
          {small && <div className="mx-auto mb-2 h-px w-6 bg-gray-200 dark:bg-gray-800" aria-hidden="true" />}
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
  // the phone menu stays open only on the page it was opened on, so going anywhere (a menu item or the account menu) closes it
  const { pathname } = useLocation();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const mobile = openOn === pathname, setMobile = (o: boolean) => setOpenOn(o ? pathname : null);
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
            <DrawerContent side="left" aria-describedby={undefined}>
              <DrawerHeader><DrawerTitle><span className="sr-only">Skwyd Hub</span><SkwydLogo markClass="h-8 w-7" wordClass="h-9 w-auto" /></DrawerTitle></DrawerHeader>
              <DrawerBody className="flex flex-col"><NavList onGo={() => setMobile(false)} /></DrawerBody>
              <div className="mt-auto pt-4"><UserMenu /></div>
            </DrawerContent>
          </Drawer>
          <Link to="/" aria-label="Skwyd Hub" className="px-1"><SkwydLogo markClass="h-8 w-7" wordClass="h-9 w-auto" /></Link>
        </div>
        <UserMenu compact />
      </div>
    </>
  );
}
