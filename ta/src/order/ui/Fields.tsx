// Form pieces for checkout and the account: a labelled field, and a phone number with its country code.
import { useState, type ReactNode } from "react";
import { Callout } from "@/components/tremor/Callout";
import { Input } from "@/components/tremor/Input";
import { Label } from "@/components/tremor/Label";
import { cx } from "@/components/tremor/utils";
import { DialPick } from "@/lib/flags";
import type { Pub } from "../lib/types";
import { ccHome, phJoin, phSplit } from "./phone-lib";

export function Field({ id, label, children, className }: { id?: string; label: ReactNode; children: ReactNode; className?: string }) {
  return <div className={cx("space-y-1.5", className)}><Label htmlFor={id} className="font-medium">{label}</Label>{children}</div>;
}
export const Sec = ({ children }: { children: ReactNode }) => <h3 className="mt-6 mb-3 text-xs font-semibold tracking-wide text-gray-500 uppercase first:mt-0 dark:text-gray-400">{children}</h3>;
/** a message under a form: Tremor's Callout (error, warning, success or info) */
export const Note = ({ children, variant = "error", className }: { children?: string | false | null; variant?: "error" | "warning" | "success" | "default"; className?: string }) =>
  (children ? <Callout role={variant === "error" ? "alert" : "status"} variant={variant} title={children} className={cx("mt-3 px-3 py-2.5", className)} /> : null);
export const Err = ({ children }: { children?: string | false | null }) => <Note>{children}</Note>;

/** a phone number: country code picker, then the number; onChange gets "+96170123456" */
export function PhoneField({ id, label, value, pub, onChange, disabled }: { id: string; label: ReactNode; value: string; pub: Pub; onChange: (v: string) => void; disabled?: boolean }) {
  const [init] = useState(() => phSplit(value, ccHome(pub))), [cc, setCc] = useState(init[0]), [n, setN] = useState(init[1]);
  return (
    <Field id={id} label={label}>
      <div className="relative grid grid-cols-[8.5rem_1fr] gap-2">
        <DialPick short value={cc} disabled={disabled} onChange={d => { setCc(d); onChange(phJoin(d, n)); }} className="max-sm:h-[2.625rem] max-sm:text-base [&>span]:truncate" />
        <Input id={id} type="tel" inputMode="tel" autoComplete="tel-national" value={n} disabled={disabled} onChange={e => { setN(e.target.value); onChange(phJoin(cc, e.target.value)); }} />
      </div>
    </Field>
  );
}
