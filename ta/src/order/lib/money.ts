// Prices as the business set them (Account settings → Business and Currency): "USD 5.00", "$5.00", "L.L. 450,000"
import type { Pub } from "./types";

const join = (s: string, n: string) => (/[\p{L}.]$/u.test(s) ? s + " " + n : s + n);   // a code or word gets a space, a symbol sits against the number
export const money = (pub: Pub) => (n: number | string | undefined | null) => join(pub.symbol || pub.currency || "USD", (+(n || 0) || 0).toLocaleString("en-US", { minimumFractionDigits: pub.decimals, maximumFractionDigits: pub.decimals }));
/** the same amount in the secondary currency ("" when there is none) */
export const money2 = (pub: Pub) => (n: number | string | undefined | null) => pub.currency2 && +(pub.rate2 || 0)
  ? join(pub.symbol2 || pub.currency2, ((+(n || 0) || 0) * +(pub.rate2 || 0)).toLocaleString("en-US", { minimumFractionDigits: +(pub.decimals2 || 0) || 0, maximumFractionDigits: +(pub.decimals2 || 0) || 0 })) : "";
