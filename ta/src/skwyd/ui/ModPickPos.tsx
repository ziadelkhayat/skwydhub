// The call center's item windows (its own Tremor copies of the POS ones, in pages/cc/cc-items.tsx): the modifier window (option tiles, Add · price)
// and the variant window, opened in the menu's place with the cart in view on the left. answers { options, unitPrice, mods, note }.
import { createRoot } from "react-dom/client";
import { ModPicker, PriceAsk, VariantPicker } from "../pages/cc/cc-items";

type Opt = { id: string; modifierId: string; name: string; price: number; oos?: boolean };
type Link = { modifierId: string; min?: number; max?: number; free?: number; multi?: boolean; defaults?: string[] };
type PickIn = { name: string; basePrice: number; links: Link[]; groups: Record<string, { name: string }>; options: Opt[]; money: (n: number) => string; askNote?: boolean;
  // editing a cart line: what was picked, its note, its discount and quantity (the discount is then asked too)
  edit?: { initial: { id: string; modifierId?: string }[]; note?: string; qty: number; disc?: { kind: "pct" | "amt"; v: string } } };
type PickOut = { options: { id: string; modifierId: string; name: string; price: number }[]; unitPrice: number; mods: string; note?: string; disc?: { kind: "pct" | "amt"; v: number } };

// the call center's cart column and menu place (CallCenterOrder uses this same object as CC_AREA; top and bottom are measured there)
export const AREA = { cartW: "33%", top: 0, bottom: 0, bg: "" };
// open a window outside the page's tree and wait for its answer
let closeOpen: (() => void) | null = null;
// a top button pressed while an item window is open: the item window closes (nothing changed), the pressed one opens
export const closeItemWin = () => closeOpen?.();
function host<T>(render: (done: (v: T | null) => void) => React.ReactNode) {
  closeOpen?.();
  return new Promise<T | null>(resolve => { const el = document.createElement("div"); document.body.appendChild(el); const root = createRoot(el);
    let over = false;
    const done = (v: T | null) => { if (over) return; over = true; if (closeOpen === shut) closeOpen = null; resolve(v); setTimeout(() => { root.unmount(); el.remove(); }, 0); }, shut = () => done(null);
    closeOpen = shut; root.render(render(done)); });
}

export function pickModsPos(o: PickIn): Promise<(PickOut & { qty?: number; remove?: boolean }) | null> {
  const opts = (o.options || []).map(x => ({ ...x, oos: !!x.oos }));
  const links = (o.links || []).filter(l => opts.some(x => x.modifierId === l.modifierId));
  if (!links.length && !o.askNote && !o.edit) return Promise.resolve({ options: [], unitPrice: +o.basePrice || 0, mods: "" });
  return host<PickOut & { qty?: number; remove?: boolean }>(done => <ModPicker name={o.name} basePrice={+o.basePrice || 0} data={{ links, groups: o.groups || {}, options: opts }} money={o.money} area={AREA}
    edit={o.edit ? { options: o.edit.initial, note: o.edit.note, qty: o.edit.qty } : undefined}
    onRemove={o.edit ? () => done({ options: [], unitPrice: 0, mods: "", remove: true }) : undefined}   /* editing a cart line: Remove item */
    onDone={r => done(r && { options: r.options, unitPrice: r.unitPrice, mods: r.mods, note: r.note, qty: r.qty,
      // editing a line keeps its discount (changed from the line's own window)
      ...(o.edit ? { disc: o.edit.disc ? { kind: o.edit.disc.kind, v: +o.edit.disc.v || 0 } : { kind: "pct" as const, v: 0 } } : {}) })} />);
}

// an out-of-stock variant shows greyed out and can't be picked; a single variant is taken as it is (only when it is in stock)
export function pickVariantPos<V extends { name: string; price: number; id?: string; oos?: boolean }>(o: { name: string; setName: string; variants: V[]; money: (n: number) => string }): Promise<V | null> {
  const list = (o.variants || []).filter(v => v && v.name); if (list.length < 2) return Promise.resolve(list[0] && !list[0].oos ? list[0] : null);
  return host<V>(done => <VariantPicker name={o.name} setName={o.setName} money={o.money} list={list.map((v, i) => ({ name: v.name, price: +v.price || 0, id: String(v.id ?? i), oos: !!v.oos }))} area={AREA}
    onDone={id => done(id == null ? null : list.find((v, i) => String(v.id ?? i) === id && !v.oos) || null)} />);
}

// an open-price item: its price asked first (null: closed)
export const askPricePos = (o: { name: string; money: (n: number) => string }) => host<number>(done => <PriceAsk name={o.name} money={o.money} area={AREA} onDone={done} />);
