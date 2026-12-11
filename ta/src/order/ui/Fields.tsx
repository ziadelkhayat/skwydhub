// Form pieces for checkout and the account: a labelled field, and a phone number with its country code.
import { useState, type ReactNode } from "react";
import { Input } from "@/components/tremor/Input";
import { Label } from "@/components/tremor/Label";
import { cx } from "@/components/tremor/utils";
import { DialPick, isoOf } from "@/lib/flags";
import { WORLD } from "@/lib/world";
import type { Pub } from "../lib/types";

export function Field({ id, label, children, className }: { id?: string; label: ReactNode; children: ReactNode; className?: string }) {
  return <div className={cx("space-y-1.5", className)}><Label htmlFor={id} className="font-medium">{label}</Label>{children}</div>;
}
export const Sec = ({ children }: { children: ReactNode }) => <h3 className="mt-6 mb-3 text-xs font-semibold tracking-wide text-gray-500 uppercase first:mt-0 dark:text-gray-400">{children}</h3>;
export const Err = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400">{children}</p> : null);

// the business's own country first (Account settings → Business), else Lebanon
const DIALS = [...new Set(WORLD.map(r => r[1]))].sort((a, b) => b.length - a.length);
export const ccHome = (pub: Pub) => { const n = String(pub.country || "").toLowerCase(), k = String(pub.countryCode || "").toUpperCase();
  return WORLD.find(r => r[0].toLowerCase() === n)?.[1] || WORLD.find(r => isoOf(r[0]) === k)?.[1] || (/^\+\d+$/.test(k) ? k : "") || "+961"; };
export const phSplit = (v: string | null | undefined, home: string): [string, string] => { let x = String(v || "").replace(/[^\d+]/g, ""); if (x.startsWith("00")) x = "+" + x.slice(2);
  const c = x.startsWith("+") && DIALS.find(d => x.startsWith(d)); return c ? [c, x.slice(c.length)] : [home, x.replace(/^\+/, "")]; };
export const phJoin = (cc: string, n: string) => { const d = String(n || "").replace(/\D/g, "").replace(/^0+/, ""); return d ? cc + d : ""; };

/** a phone number: country code picker, then the number; onChange gets "+96170123456" */
export function PhoneField({ id, label, value, pub, onChange, disabled }: { id: string; label: ReactNode; value: string; pub: Pub; onChange: (v: string) => void; disabled?: boolean }) {
  const [init] = useState(() => phSplit(value, ccHome(pub))), [cc, setCc] = useState(init[0]), [n, setN] = useState(init[1]);
  return (
    <Field id={id} label={label}>
      <div className="relative grid grid-cols-[7rem_1fr] gap-2">
        <DialPick short value={cc} disabled={disabled} onChange={d => { setCc(d); onChange(phJoin(d, n)); }} className="max-sm:h-[2.625rem] max-sm:text-base [&>span]:truncate" />
        <Input id={id} type="tel" inputMode="tel" autoComplete="tel-national" value={n} disabled={disabled} onChange={e => { setN(e.target.value); onChange(phJoin(cc, e.target.value)); }} />
      </div>
    </Field>
  );
}
