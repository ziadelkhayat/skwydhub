// One window for the ordering page: slides up from the bottom on a phone, a centred dialog on a wider screen. Tremor's Dialog look.
import * as D from "@radix-ui/react-dialog";
import { RiArrowLeftLine, RiCloseLine } from "@remixicon/react";
import type { ReactNode } from "react";
import { cx } from "@/components/tremor/utils";

export function Sheet({ open, onClose, title, back, footer, children, wide, bodyClass }: {
  open: boolean; onClose: () => void; title: ReactNode; back?: () => void; footer?: ReactNode; children: ReactNode; wide?: boolean; bodyClass?: string;
}) {
  return (
    <D.Root open={open} onOpenChange={o => { if (!o) onClose(); }}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-dialog-overlay-show dark:bg-black/60" />
        <D.Content aria-describedby={undefined} onOpenAutoFocus={e => e.preventDefault()}
          className={cx(
            "fixed z-50 flex max-h-[92dvh] flex-col border-gray-200 bg-white shadow-lg focus:outline-none dark:border-gray-800 dark:bg-gray-950",
            "inset-x-0 bottom-0 rounded-t-2xl border-t data-[state=open]:animate-slide-up-and-fade",
            "sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[86dvh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:data-[state=open]:animate-dialog-content-show",
            wide ? "sm:w-[min(40rem,calc(100vw-2rem))]" : "sm:w-[min(30rem,calc(100vw-2rem))]",
          )}>
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-gray-300 sm:hidden dark:bg-gray-700" aria-hidden="true" />
          <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-3 py-2.5 dark:border-gray-800">
            {back ? <button type="button" onClick={back} aria-label="Back" className="flex size-9 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-900"><RiArrowLeftLine className="size-5" /></button> : <span className="size-9" />}
            <D.Title className="flex-1 truncate text-center text-base font-semibold text-gray-900 dark:text-gray-50">{title}</D.Title>
            <D.Close aria-label="Close" className="flex size-9 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-900"><RiCloseLine className="size-5" /></D.Close>
          </div>
          <div className={cx("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4", bodyClass)}>{children}</div>
          {footer && <div className="shrink-0 border-t border-gray-200 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-gray-800">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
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
    ? <button type="button" onClick={onClick} className={cx("flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-900", className)}>{In}</button>
    : <div className={cx("flex w-full items-center gap-3 px-2 py-2.5", className)}>{In}</div>;
}
