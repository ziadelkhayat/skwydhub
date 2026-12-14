// The Foodics Console page header: the page title (28px, regular) on the left and the page's main buttons on the right.
// The layout draws the title (GroupTabs / PageBreadcrumb); a page puts its buttons there with <PageActions>,
// and a list (DataTable) moves its own buttons there with <TitleActions>.
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FilterBoxed } from "@/components/tremor/data-table/FilterSelect";

const SLOT = "page-actions";

export function PageTitle({ title }: { title: ReactNode }) {
  return (
    <div className="mb-6 in-[.bo]:mb-16 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-[28px] leading-10 font-normal break-words text-black dark:text-gray-50">{title}</h1>
      <div id={SLOT} className="flex flex-wrap items-center gap-2 empty:hidden" />
    </div>
  );
}

/** finds the title's button slot once this spot is on the page (not from inside a dialog); until then the buttons stay where they are */
function useSlot() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const ref = (el: HTMLElement | null) => { if (el && !slot && !el.closest("[role=dialog]")) { const s = document.getElementById(SLOT); if (s) setSlot(s); } };
  return [slot, ref] as const;
}

/** the page's main buttons (Create…, Import / Export, Sort): beside the page title, or on their own row when the page has no title */
export function PageActions({ children }: { children: ReactNode }) {
  const [slot, ref] = useSlot();
  const c = <FilterBoxed.Provider value="bar">{children}</FilterBoxed.Provider>;   // Brand / Store pickers here draw as Foodics "All …" boxes
  return slot ? createPortal(c, slot) : <div ref={ref} className="mb-4 flex flex-wrap items-center justify-end gap-2">{c}</div>;
}

/** a list's buttons: beside the page title on a page, in place inside a dialog or where the page has no title */
export function TitleActions({ children }: { children: ReactNode }) {
  const [slot, ref] = useSlot();
  const c = <FilterBoxed.Provider value="bar">{children}</FilterBoxed.Provider>;
  return slot ? createPortal(c, slot) : <span ref={ref} className="contents">{c}</span>;
}
