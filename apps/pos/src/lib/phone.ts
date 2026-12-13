// Phone numbers: how many digits each country's numbers have after its dialing code (Lebanon: +961 then 8 digits) (copied from the web, ta/src/lib/phone.ts: keep the two the same)
import { WORLD } from "./world";

// [fewest, most] digits after the code (without the leading 0); countries not listed take 6–12
const PHONE_LEN: Record<string, [number, number]> = {
  "+961": [8, 8], "+971": [9, 9], "+966": [9, 9], "+974": [8, 8], "+965": [8, 8], "+973": [8, 8], "+968": [8, 8], "+962": [9, 9], "+963": [9, 9], "+964": [10, 10],
  "+20": [10, 10], "+90": [10, 10], "+212": [9, 9], "+213": [9, 9], "+216": [8, 8], "+218": [9, 10], "+249": [9, 9], "+357": [8, 8], "+30": [10, 10], "+98": [10, 10],
  "+33": [9, 9], "+44": [10, 10], "+1": [10, 10], "+49": [10, 11], "+39": [9, 10], "+34": [9, 9], "+31": [9, 9], "+32": [8, 9], "+41": [9, 9], "+43": [10, 13],
  "+46": [7, 9], "+47": [8, 8], "+45": [8, 8], "+351": [9, 9], "+353": [9, 9], "+48": [9, 9], "+7": [10, 10], "+380": [9, 9], "+40": [9, 9],
  "+91": [10, 10], "+92": [10, 10], "+880": [10, 10], "+86": [11, 11], "+81": [10, 10], "+82": [9, 10], "+63": [10, 10], "+60": [9, 10], "+62": [9, 12], "+65": [8, 8], "+66": [9, 9],
  "+61": [9, 9], "+64": [8, 10], "+55": [10, 11], "+52": [10, 10], "+54": [10, 10], "+57": [10, 10], "+27": [9, 9], "+234": [10, 10], "+254": [9, 9], "+233": [9, 9],
};
const DIALS = () => [...new Set([...Object.keys(PHONE_LEN), ...WORLD.map(r => r[1])])].filter(Boolean).sort((a, b) => b.length - a.length);
/** the dialing code a full number starts with (+96170123456 → +961) */
const dialOfPhone = (phone: string) => { const p = String(phone || "").replace(/[^\d+]/g, ""); return p.startsWith("+") ? DIALS().find(d => p.startsWith(d)) || "" : ""; };
/** "" when the number has the right number of digits for its country, otherwise what's wrong (e.g. "Lebanon numbers have 8 digits after +961") */
export function phoneCheck(phone: string): string {
  const p = String(phone || "").replace(/[^\d+]/g, ""); if (!p.replace(/\D/g, "")) return "Enter the phone number";
  const d = dialOfPhone(p); if (!d) return p.replace(/\D/g, "").length >= 7 ? "" : "Enter a valid phone number";
  const n = p.slice(d.length).replace(/\D/g, "").length, [a, b] = PHONE_LEN[d] || [6, 12];
  if (n >= a && n <= b) return "";
  const name = d === "+1" ? "US / Canada" : WORLD.find(r => r[1] === d)?.[0] || d;
  return `${name} numbers have ${a === b ? a : a + " to " + b} digits after ${d}`;
}
export const phoneOk = (phone: string) => !phoneCheck(phone);
