// One window for the ordering page: slides up from the bottom on a phone, a centred dialog on a wider screen. Tremor's Drawer, laid out as a bottom sheet.
import { RiArrowLeftSLine, RiCloseLine } from "@remixicon/react";
import type { ReactNode } from "react";
import { Button } from "@/components/tremor/Button";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/tremor/Drawer";
import { cx } from "@/components/tremor/utils";
import { useFocusBack } from "../lib/focus-back";

const iconBtn = "size-9 border-0 p-0 text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-900";

export function Sheet({ open, onClose, title, back, footer, children, wide, bodyClass }: {
  open: boolean; onClose: () => void; title: ReactNode; back?: () => void; footer?: ReactNode; children: ReactNode; wide?: boolean; bodyClass?: string;
}) {
  const fb = useFocusBack();
  return (
    <Drawer open={open} onOpenChange={o => { if (!o) onClose(); }}>
      <DrawerContent aria-describedby={undefined}
        // on open, focus the window itself rather than its first control (no keyboard pops up on a phone), so Tab starts inside it and stays there
        onOpenAutoFocus={e => { fb.remember(); e.preventDefault(); (e.target as HTMLElement | null)?.focus({ preventScroll: true }); }} onCloseAutoFocus={fb.restore}
        className={cx(
          "mx-0 max-h-[92dvh] overflow-visible p-0 shadow-lg focus-visible:outline-0 sm:p-0 dark:border-gray-800 dark:bg-gray-950",
          "inset-x-0 inset-y-auto bottom-0 w-full rounded-none rounded-t-2xl border-0 border-t max-sm:inset-x-0 data-[state=closed]:animate-none! data-[state=open]:animate-slide-up-and-fade!",
          "sm:inset-x-auto sm:inset-y-auto sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:max-h-[86dvh] sm:max-w-none sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:data-[state=open]:animate-dialog-content-show!",
          wide ? "sm:w-[min(40rem,calc(100vw-2rem))]" : "sm:w-[min(30rem,calc(100vw-2rem))]",
        )}>
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-gray-300 sm:hidden dark:bg-gray-700" aria-hidden="true" />
        <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-3 py-2.5 dark:border-gray-800">
          {back ? <Button variant="ghost" type="button" onClick={back} aria-label="Back" className={iconBtn}><RiArrowLeftSLine className="size-5" /></Button> : <span className="size-9" />}
          <DrawerTitle className="flex-1 truncate text-center text-base font-semibold text-gray-900 dark:text-gray-50">{title}</DrawerTitle>
          <DrawerClose asChild><Button variant="ghost" aria-label="Close" className={iconBtn}><RiCloseLine className="size-5" /></Button></DrawerClose>
        </div>
        <div className={cx("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4", bodyClass)}>{children}</div>
        {footer && <div className="shrink-0 border-t border-gray-200 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-gray-800">{footer}</div>}
      </DrawerContent>
    </Drawer>
  );
}

/** a row that opens something: icon, title, line under it, chevron */
export function Row({ icon, title, sub, onClick, right, active, className }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; onClick?: () => void; right?: ReactNode; active?: boolean; className?: string }) {
  const In = (
    <>
      {icon && <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full [&>svg]:size-5", active ? "bg-blue-500 text-white" : "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400")}>{icon}</span>}
      <span className="min-w-0 flex-1"><b className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-50">{title}</b>{sub && <small className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">{sub}</small>}</span>
      {right}
    </>
  );
  return onClick
    ? <Button variant="ghost" type="button" onClick={onClick} className={cx("flex w-full items-center justify-start gap-3 rounded-lg border-0 px-2 py-2.5 text-left font-normal whitespace-normal hover:bg-gray-50 dark:hover:bg-gray-900", className)}>{In}</Button>
    : <div className={cx("flex w-full items-center gap-3 px-2 py-2.5", className)}>{In}</div>;
}
