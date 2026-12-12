// Phone numbers on the order site: the home country code, and splitting "+96170123456" into code and number (kept out of Fields.tsx so it only exports components).
import { isoOf } from "@/lib/flags-lib";
import { WORLD } from "@/lib/world";
import type { Pub } from "../lib/types";

// the business's own country first (Account settings → Business), else Lebanon
const DIALS = [...new Set(WORLD.map(r => r[1]))].sort((a, b) => b.length - a.length);
export const ccHome = (pub: Pub) => { const n = String(pub.country || "").toLowerCase(), k = String(pub.countryCode || "").toUpperCase();
  return WORLD.find(r => r[0].toLowerCase() === n)?.[1] || WORLD.find(r => isoOf(r[0]) === k)?.[1] || (/^\+\d+$/.test(k) ? k : "") || "+961"; };
export const phSplit = (v: string | null | undefined, home: string): [string, string] => { let x = String(v || "").replace(/[^\d+]/g, ""); if (x.startsWith("00")) x = "+" + x.slice(2);
  const c = x.startsWith("+") && DIALS.find(d => x.startsWith(d)); return c ? [c, x.slice(c.length)] : [home, x.replace(/^\+/, "")]; };
export const phJoin = (cc: string, n: string) => { const d = String(n || "").replace(/\D/g, "").replace(/^0+/, ""); return d ? cc + d : ""; };
