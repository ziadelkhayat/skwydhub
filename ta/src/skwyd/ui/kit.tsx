// Shared bits for the Skwyd pages, built only from Tremor Raw parts: a card (or titled settings section),
// a label/value pair and a form row (Tremor Label over one field).
import { RiInformationLine } from "@remixicon/react";
import { Children, cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { Card as TremorCard } from "@/components/tremor/Card";
import { Input } from "@/components/tremor/Input";
import { Label } from "@/components/tremor/Label";
import { SelectNative } from "@/components/tremor/SelectNative";
import { SelectTrigger } from "@/components/tremor/Select";
import { Textarea } from "@/components/tremor/Textarea";
import { cx } from "@/components/tremor/utils";
import { Section } from "./Section";
import { Tooltip } from "@/components/tremor/Tooltip";

/** Tremor Card; with a title it is a template settings section (title on the left, the card on the right) */
export const Card = ({ title, action, desc, children, className }: { title?: string; action?: ReactNode; desc?: ReactNode; children: ReactNode; className?: string }) =>
  title == null ? <TremorCard className={className}>{children}</TremorCard> : <Section title={title} desc={desc} act={action} className={className}>{children}</Section>;

export const L = ({ l, children }: { l: string; children: ReactNode }) => <div><p className="mb-1 text-sm text-gray-500 dark:text-gray-400">{l}</p><div className="text-sm font-medium text-gray-900 dark:text-gray-50">{children}</div></div>;

// the Tremor fields that show Tremor's error state (hasError)
const HAS_ERROR = new Set<unknown>([Input, Textarea, SelectNative, SelectTrigger]);
const empty = (v: unknown) => v == null || v === "";

/** A form row: Tremor Label tied to its field. A required field that is still empty shows Tremor's error state. */
export function F({ l, req, help, full, children }: { l: string; req?: boolean; help?: string; full?: boolean; children: ReactNode }) {
  const gen = useId(), bo = typeof document !== "undefined" && document.documentElement.classList.contains("bo");
  let kid = children, id: string | undefined;
  if (isValidElement(children)) {
    const el = children as ReactElement<any>, p = el.props;
    id = p.id ?? gen;
    const bad = req && empty(p.value) && !bo;   // back office: Foodics marks a field red only after Save (the message above says what is missing)
    const isTrigger = (c: ReactNode) => isValidElement(c) && c.type === SelectTrigger;
    if (HAS_ERROR.has(el.type)) kid = cloneElement(el, { id, ...(bad ? { hasError: true } : {}) });
    else if (Children.toArray(p.children).some(isTrigger))   // a Tremor Select: the label and the error go to its trigger
      kid = cloneElement(el, {}, Children.map(p.children, (c: ReactNode) => isTrigger(c) ? cloneElement(c as ReactElement<any>, { id, ...(bad ? { hasError: true } : {}) }) : c));
    else id = undefined;
  }
  return (
    <div className={cx("flex w-full flex-col gap-1.5", full && "col-span-full")}>
      {/* back office: Foodics keeps a field's help behind a grey ⓘ beside the label (shown on hover or tap) */}
      {bo && help ? <div className="mb-1.5 flex items-center gap-1.5"><Label htmlFor={id} className="block font-medium">{l}{req && <span className="text-red-600 dark:text-red-500">*</span>}</Label>
        <Tooltip content={help} side="top" asChild className="max-w-xs"><button type="button" aria-label={help} className="inline-flex text-gray-500 dark:text-gray-400"><RiInformationLine className="size-4" aria-hidden="true" /></button></Tooltip></div>
        : <Label htmlFor={id} className="mb-1.5 block font-medium">{l}{req && <span className="text-red-600 dark:text-red-500">{bo ? "*" : " *"}</span>}</Label>}{kid}
      {help && !bo && <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">{help}</p>}
    </div>);
}
