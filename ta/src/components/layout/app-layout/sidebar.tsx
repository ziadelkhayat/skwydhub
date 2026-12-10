import { SkwydLogo, SkwydMark } from "@/components/shared/skwyd-logo";
// Tremor dashboard template navigation: fixed sidebar on large screens, a top bar with a drawer on phones and tablets.
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { RiArrowLeftDoubleLine, RiArrowRightDoubleLine, RiCloseLine, RiMenuLine } from "@remixicon/react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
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

// Edge to edge: a faded blue menu down the left edge; the open page is a deeper faded blue block
export const itemCls = (on: boolean, small?: boolean) => cx(
  on ? "bg-[#D6E6F7] font-semibold text-[#0C447C] dark:bg-blue-500/15 dark:text-blue-200" : "font-medium text-[#3D5A7A] hover:bg-[#E3EEF9] hover:text-[#0C447C] dark:text-gray-400 hover:dark:bg-white/5 hover:dark:text-gray-100",
  "flex w-full items-center gap-x-2.5 rounded-[10px] py-2 text-sm transition", small ? "justify-center px-0" : "px-2.5",
  focusRing,
);
/** the menu folded to icons (remembered on this device); the page beside it reads --sb-w */
export function useSideSmall() {
  const [small, setSmall] = useState(() => { try { return localStorage.getItem("skwydSideSmall") === "1"; } catch { return false; } });
  useEffect(() => {
    document.documentElement.style.setProperty("--sb-w", small ? "4.5rem" : "15rem");
    try { localStorage.setItem("skwydSideSmall", small ? "1" : "0"); } catch { /* private mode */ }
  }, [small]);
  return [small, setSmall] as const;
}
/** the edge menu's frame: full height on the left, faded blue, a line on its right; the fold button at the bottom */
export const EDGE = "flex grow flex-col gap-y-5 overflow-y-auto overflow-x-hidden border-r border-[#DDE9F6] bg-[#EEF5FC] px-3 py-4 dark:border-[#1E2C40] dark:bg-[#0F1826]";
export function FoldButton({ small, onClick }: { small: boolean; onClick: () => void }) {
  const I = small ? RiArrowRightDoubleLine : RiArrowLeftDoubleLine;
  return <div className={cx("mt-auto flex pt-2", small ? "justify-center" : "justify-end")}>
    <button type="button" onClick={onClick} aria-label={small ? "Open the menu" : "Fold the menu"} title={small ? "Open the menu" : "Fold the menu"}
      className={cx("flex size-9 items-center justify-center rounded-[10px] bg-[#185FA5]/10 text-[#185FA5] hover:bg-[#185FA5]/15 dark:bg-white/10 dark:text-blue-200", focusRing)}><I className="size-5" aria-hidden="true" /></button></div>;
}

function NavList({ onGo, small }: { onGo?: () => void; small?: boolean }) {
  const { pathname } = useLocation();
  const sections = useSections();
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col">
      {sections.map(sec => (
        <div key={sec.label} className="mt-3 first:mt-0">
          {small ? <div className="mx-auto mb-2 h-px w-6 bg-[#DDE9F6] dark:bg-[#1E2C40]" aria-hidden="true" /> : <div className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-[#6A86A3] uppercase dark:text-gray-500">{sec.label}</div>}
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
  const [mobile, setMobile] = useState(false), [small, setSmall] = useSideSmall();
  return (
    <>
      {/* sidebar (lg+): edge to edge, folds to icons with the button at the bottom */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-50 lg:flex lg:flex-col lg:transition-[width] lg:duration-200" style={{ width: "var(--sb-w, 15rem)" }}>
        <aside className={EDGE}>
          <Link to="/" aria-label="Skwyd Hub" className={cx("flex items-center justify-center pt-1", focusRing)}>{small ? <SkwydMark markClass="h-11 w-9" /> : <SkwydLogo stacked markClass="h-12 w-10" wordClass="h-9 w-auto" />}</Link>
          <NavList small={small} />
          <FoldButton small={small} onClick={() => setSmall(!small)} />
        </aside>
      </div>
      {/* top bar (below lg): the menu button and logo on the left, the account on the right; the menu opens from the left */}
      <div className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-x-2 border-b border-[#DDE9F6] bg-white px-2 sm:px-4 lg:hidden dark:border-[#1E2C40] dark:bg-[#0F1826]">
        <div className="flex items-center gap-1">
          <DialogPrimitive.Root open={mobile} onOpenChange={setMobile}>
            <DialogPrimitive.Trigger aria-label="Open menu" className={cx("rounded-md p-2 text-gray-700 hover:bg-gray-100 dark:text-gray-300 hover:dark:bg-gray-400/10", focusRing)}>
              <RiMenuLine className="size-6 sm:size-5" aria-hidden="true" />
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-black/30 data-[state=open]:animate-dialogOverlayShow" />
              <DialogPrimitive.Content aria-describedby={undefined} onOpenAutoFocus={e => e.preventDefault()} className="fixed inset-y-2 left-2 z-[101] flex w-[min(17rem,calc(100vw-1rem))] flex-col overflow-y-auto rounded-[16px] border border-[#DDE9F6] bg-[#EEF5FC] p-4 shadow-lg data-[state=open]:animate-drawerSlideRightAndFade dark:border-[#1E2C40] dark:bg-[#0F1826]">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <DialogPrimitive.Title><span className="sr-only">Skwyd Hub</span><SkwydLogo stacked markClass="h-11 w-9" wordClass="h-8 w-auto" /></DialogPrimitive.Title>
                  <DialogPrimitive.Close aria-label="Close menu" className={cx("rounded-md p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-900", focusRing)}><RiCloseLine className="size-5" /></DialogPrimitive.Close>
                </div>
                <NavList onGo={() => setMobile(false)} />
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
          <Link to="/" aria-label="Skwyd Hub" className="px-1"><SkwydLogo markClass="h-8 w-7" wordClass="h-9 w-auto" /></Link>
        </div>
        <UserMenu compact />
      </div>
    </>
  );
}
