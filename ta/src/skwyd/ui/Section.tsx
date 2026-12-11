// Tremor dashboard template settings section: title and description on the left, content on the right (in a Tremor Card).
import * as React from "react";
import { Card } from "@/components/tremor/Card";
import { TabNavigation, TabNavigationLink } from "@/components/tremor/TabNavigation";
import { cx } from "@/components/tremor/utils";

export function Section({ title, desc, act, children, card = true, className }: { title: React.ReactNode; desc?: React.ReactNode; act?: React.ReactNode; children: React.ReactNode; card?: boolean; className?: string }) {
  // the title (and its buttons) on top of the card; full width, so it lines up with the cards around it
  return (
    <section className={cx("mx-auto w-full py-4", className)}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="scroll-mt-10 font-semibold text-gray-900 dark:text-gray-50">{title}</h2>
          {desc && <p className="mt-1 text-sm leading-6 text-gray-500">{desc}</p>}
        </div>
        {act && <div className="flex flex-wrap gap-2">{act}</div>}
      </div>
      <div className="min-w-0">{card ? <Card>{children}</Card> : children}</div>
    </section>
  );
}

/** tabs in the same look as the Dashboard tabs (Tremor Tab Navigation), like every filter tab in the portal */
export function LineTabs({ value, onChange, items, className }: { value: string; onChange: (v: string) => void; items: [string, React.ReactNode][]; className?: string }) {
  return (
    <div className="min-w-0 max-w-full"><TabNavigation className={cx("no-scrollbar max-w-full overflow-x-auto", className)}>
      {items.map(([k, l]) => <TabNavigationLink key={k} asChild active={value === k}><button type="button" className="shrink-0" onClick={() => onChange(k)}>{l}</button></TabNavigationLink>)}
    </TabNavigation></div>
  );
}
