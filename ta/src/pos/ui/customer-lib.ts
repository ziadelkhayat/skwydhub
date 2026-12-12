"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// customer-lib.ts: helpers of Customer.tsx (kept apart so that file exports only components)
import { WORLD } from "@/lib/world";

// country codes for the phone (Lebanon first); the phone is saved with its code, e.g. +96171123456
export const CC: [string, string][] = [["+961", "Lebanon"], ["+971", "UAE"], ["+966", "Saudi Arabia"], ["+965", "Kuwait"], ["+974", "Qatar"], ["+973", "Bahrain"], ["+968", "Oman"], ["+962", "Jordan"], ["+20", "Egypt"], ["+963", "Syria"], ["+964", "Iraq"], ["+90", "Türkiye"], ["+33", "France"], ["+44", "UK"], ["+49", "Germany"], ["+1", "US / Canada"], ["+61", "Australia"]];

export const splitPhone = (p: string) => { const v = String(p || "").replace(/\s/g, ""); const k = [...new Set([...CC.map(c => c[0]), ...WORLD.map(r => r[1]).filter(Boolean)])].sort((a, b) => b.length - a.length).find(c => v.startsWith(c)); return k ? { cc: k, n: v.slice(k.length) } : { cc: "+961", n: v.replace(/^\+/, "") }; };

// only finished orders, in this order: Done, Void, Returned, Declined (active, pending, merged and drafts are left out)
export const HG: [string, string[]][] = [["Done", ["closed"]], ["Void", ["void"]], ["Returned", ["returned", "refund"]], ["Declined", ["declined"]]];

export const histOf = (l: any[]) => l.filter(o => HG.some(g => g[1].includes(o.status)));
