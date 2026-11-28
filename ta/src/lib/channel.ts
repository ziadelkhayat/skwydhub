// Sales channel and order source as shown everywhere:
// channel: POS, Call Center, Web Ordering, or the marketplace aggregator's own name (Talabat, Toters…)
// source: always API for Web Ordering and marketplace orders (set automatically); otherwise the source picked (Call Order, Toters…)
const ONLINE = ["online", "web"], MARKET = ["marketplace", "api"];
type O = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any
export const chName = (o: O) => !o.channel || o.channel === "pos" ? "POS" : o.channel === "callcenter" ? "Call Center" : ONLINE.includes(o.channel) ? "Web Ordering"
  : String(o.marketplace || o.aggregator || (MARKET.includes(o.channel) ? "Marketplace" : o.channel));
export const srcName = (o: O) => ONLINE.includes(String(o.channel)) || MARKET.includes(String(o.channel)) ? "API" : String(o.source || "").trim();
