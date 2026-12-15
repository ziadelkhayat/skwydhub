import { SkwydLogo } from "@/components/shared/skwyd-logo";
// Tremor dashboard template navigation: fixed sidebar on large screens, a top bar with a drawer on phones and tablets.
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { RiMenuLine } from "@remixicon/react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/tremor/Accordion";
import { Button } from "@/components/tremor/Button";
import { Drawer, DrawerBody, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/tremor/Drawer";
import { cx, focusRing } from "@/components/tremor/utils";
import { useAccess } from "@/lib/access-lib";
import { LABELS, SECTIONS, SUB_ICONS, groupOf, type NavItem } from "./nav-data";
import { UserMenu } from "./user-menu";
import { itemCls } from "./sidebar-lib";
import { isAr, tf } from "@/lib/i18n";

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
  // a group (Catalog, Inventory, Reports…) opens like a Tremor Accordion to list its pages; the group of the open page starts open
  const cur = groupOf(pathname)?.key;
  const [open, setOpen] = useState<string[]>(cur ? [cur] : []);
  const [seen, setSeen] = useState(cur);
  if (cur !== seen) { setSeen(cur); setOpen(cur ? [cur] : []); }   // going to a page of another group opens that group and closes the others
  return (
    <nav aria-label={tf("Main")} className="flex flex-1 flex-col">
      <Accordion type="multiple" dir={isAr() ? "rtl" : "ltr"} value={open} onValueChange={setOpen}>
      {sections.map(sec => (
        <div key={sec.label} aria-label={tf(sec.label)} className={small ? "mt-3 first:mt-0" : "mt-0.5 first:mt-0"}>
          {small && <div className="mx-auto mb-2 h-px w-6 bg-gray-200 dark:bg-gray-800" aria-hidden="true" />}
          <ul role="list" className="space-y-0.5">
            {sec.items.map(it => {
              const Icon = it.icon;
              if (!it.subItems) { const on = isOn(pathname, it.path);
                return <li key={it.key}><Link to={it.path!} onClick={onGo} className={itemCls(on, small)} data-nav-on={on || undefined} title={small ? tf(LABELS[it.key]) : undefined} aria-label={small ? tf(LABELS[it.key]) : undefined}><Icon className={small ? "size-5 shrink-0" : "size-4 shrink-0"} aria-hidden="true" />{small ? null : tf(LABELS[it.key])}</Link></li>; }
              const on = groupOn(pathname, it);
              return (
                <AccordionItem key={it.key} value={it.key} asChild className="border-b-0">
                  <li>
                    <AccordionTrigger className={cx(itemCls(on && !open.includes(it.key)), "w-full justify-start py-1.5 leading-normal")} data-nav-on={on || undefined}>
                      <Icon className="size-4 shrink-0" aria-hidden="true" /><span className="flex-1 truncate text-start">{tf(LABELS[it.key])}</span>
                    </AccordionTrigger>
                    <AccordionContent className="pt-0.5 pb-1">
                      <ul role="list" className="ms-[15px] space-y-0.5 border-s border-gray-200 ps-2 dark:border-gray-800">
                        {it.subItems.map(x => { const SI = SUB_ICONS[x.key], son = isOn(pathname, x.path);
                          return <li key={x.path}><Link to={x.path} onClick={onGo} className={itemCls(son)} aria-current={son ? "page" : undefined} data-nav-on={son || undefined}>{SI && <SI className="size-4 shrink-0" aria-hidden="true" />}{tf(LABELS[x.key])}</Link></li>; })}
                      </ul>
                    </AccordionContent>
                  </li>
                </AccordionItem>);
            })}
          </ul>
        </div>
      ))}
      </Accordion>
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
      <nav className="hidden lg:fixed lg:inset-y-0 lg:start-0 lg:z-50 lg:flex lg:w-72 lg:flex-col">
        <aside className="flex grow flex-col gap-y-6 overflow-y-auto border-e border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-950">
          <Link to="/" aria-label="Skwyd Hub" className={cx("flex items-center justify-center pt-1", focusRing)}><SkwydLogo stacked markClass="h-12 w-10" wordClass="h-9 w-auto" /></Link>
          <NavList />
          <div className="mt-auto"><UserMenu /></div>
        </aside>
      </nav>
      {/* top bar (below lg): the menu button and logo on the left, the account on the right; the menu opens from the left */}
      <div className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-x-2 border-b border-gray-200 bg-white px-2 sm:px-4 lg:hidden dark:border-gray-800 dark:bg-gray-950">
        <div className="flex items-center gap-1">
          <Drawer open={mobile} onOpenChange={setMobile}>
            <DrawerTrigger asChild><Button variant="ghost" aria-label={tf("Open menu")} className="p-2"><RiMenuLine className="size-6 shrink-0 sm:size-5" aria-hidden="true" /></Button></DrawerTrigger>
            <DrawerContent side="left" aria-describedby={undefined} dir={isAr() ? "rtl" : undefined}
              className={isAr() ? "right-2 left-auto data-[state=closed]:animate-drawer-slide-right-and-fade data-[state=open]:animate-drawer-slide-left-and-fade" : undefined}>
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
