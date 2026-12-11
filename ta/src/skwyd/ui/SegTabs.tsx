// Filter tabs (All · Deleted, statuses…): the same look as the Dashboard tabs (Tremor Tab Navigation) everywhere in the portal
import { TAB_SCROLL } from "./Section";
import { TabNavigation, TabNavigationLink } from "@/components/tremor/TabNavigation";
import { cx } from "@/components/tremor/utils";

export function SegTabs({ value, onChange, items, className }: { value: string; onChange: (v: string) => void; items: [string, string][]; className?: string }) {
  return (
    <div className="min-w-0 max-w-full"><TabNavigation className={cx(TAB_SCROLL, className)}>
      {items.map(([k, l]) => <TabNavigationLink key={k} asChild active={value === k}><button type="button" className="shrink-0" onClick={() => onChange(k)}>{l}</button></TabNavigationLink>)}
    </TabNavigation></div>
  );
}
