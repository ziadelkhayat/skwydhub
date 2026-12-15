// Record pages in the Tremor template style: page header, KPI cards, and a "Details" description list section.
import * as React from "react";
import { Card } from "@/components/tremor/Card";
import { Section } from "./Section";
import { t as tr } from "@/lib/i18n";

/** Tremor page header: title with badges, actions on the right; the way back is a secondary button */
export function PageHead({ back, title, badges, actions }: { back?: React.ReactNode; title: React.ReactNode; badges?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    // Foodics detail header: the Back button on its own line, then the record's name (28px) with its status, the actions on the right
    <div className="mx-auto mb-6 in-[.bo]:mb-16 flex w-full flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col items-start gap-3">
        {/* Foodics: the way back is a plain "‹ list" link, not a button */}
        <div className="fx-back -ms-1 in-[.bo]:[&_:is(a,button)]:min-h-0 in-[.bo]:[&_:is(a,button)]:border-transparent in-[.bo]:[&_:is(a,button)]:bg-transparent in-[.bo]:[&_:is(a,button)]:px-1 in-[.bo]:[&_:is(a,button)]:py-0.5 in-[.bo]:[&_:is(a,button)]:text-base in-[.bo]:[&_:is(a,button)]:shadow-none in-[.bo]:[&_:is(a,button)]:underline in-[.bo]:[&_:is(a,button)]:underline-offset-2 in-[.bo]:[&_:is(a,button)]:gap-2 in-[.bo]:[&_svg]:no-underline">{back}</div>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h2 className="truncate text-[28px] leading-10 font-normal text-black dark:text-gray-50">{title}</h2>
          {badges}<span id="record-badges" className="contents" />
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Tremor KPI cards (kpi-card-01) */
export function Kpis({ items, className }: { items: [React.ReactNode, React.ReactNode][]; className?: string }) {
  return (
    <dl className={"mx-auto mb-6 grid w-full grid-cols-2 gap-4 sm:gap-6 in-[.bo]:mb-16 in-[.bo]:max-w-[1072px] in-[.bo]:sm:gap-4 " + (className || (items.length > 4 ? "sm:grid-cols-3 lg:grid-cols-5" : "lg:grid-cols-4"))}>
      {items.map(([l, v], i) => (
        <Card key={i} className="p-4 sm:p-6">
          <dt className="text-xl text-black dark:text-gray-300">{l}</dt>
          <dd className="mt-2 text-[28px] leading-10 font-normal break-words text-black dark:text-gray-50">{v}</dd>
        </Card>
      ))}
    </dl>
  );
}

/** "Details": the record's fields as a description list, in a template settings section */
export function InfoList({ rows, title = "Details", desc, act }: { rows: [string, React.ReactNode][]; title?: string; desc?: React.ReactNode; act?: React.ReactNode }) {
  return (
    <Section title={tr(title)} desc={desc} act={act}>
      {/* Foodics read-only fields: two columns, a grey 15px label over the value, a line under each */}
      <dl className="grid grid-cols-1 gap-x-10 gap-y-4 sm:grid-cols-2">
        {rows.map(([l, v]) => (
          <div key={l} className="min-w-0 border-b border-gray-300 pb-1 dark:border-gray-800">
            <dt className="text-[15px] leading-6 text-gray-500 dark:text-gray-400">{l}</dt>
            <dd className="text-base break-words text-gray-900 dark:text-gray-50">{v}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/** Foodics record field card (no title): 1072px, centred, two columns of grey label over value with a line under each, 64px above what follows */
export function FieldCard({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <Card className="mx-auto mb-16 max-w-[1072px] py-5">
      <dl className="grid grid-cols-1 gap-x-12 gap-y-5 sm:grid-cols-2">
        {rows.map(([l, v]) => (
          <div key={l} className="min-w-0 border-b border-gray-300 pb-1 dark:border-gray-800">
            <dt className="mb-1 text-[15px] leading-6 text-gray-500 dark:text-gray-400">{l}</dt>
            <dd className="min-h-6 text-base break-words text-gray-900 dark:text-gray-50">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
