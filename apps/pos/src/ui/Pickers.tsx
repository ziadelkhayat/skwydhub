// The windows the register opens over the sale: modifiers, variants, a number (open price, discount).
// Same rules as modpick.js: min/max per modifier, free options, repeatable options, a note on the item.
import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { OnScreenKeyboard, useKbHeight } from "./Keyboard";
import { modRule, type ComboGroupAt, type ModData, type ModOpt } from "../lib/pos";
import { C, R, shadowLg } from "../lib/theme";
import { Icon } from "./Icon";
import { AmountBox, Btn, Count, IconBtn, Input, Pad, Pill, Stepper, T, tileSurface } from "./kit";
import { Bubble, touched } from "./Bubble";

export function Sheet({ title, onClose, width = 680, children, footer }: { title: string; onClose: () => void; width?: number; children: React.ReactNode; footer?: React.ReactNode }) {
  const kbH = useKbHeight();
  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose}>
      <Pressable accessible={false} accessibilityLabel="Close" onPress={onClose} onTouchStart={touched} {...({ onPointerDown: touched } as any)} style={{ flex: 1, backgroundColor: C.scrim, alignItems: "center", justifyContent: "center", padding: 24, paddingBottom: 24 + kbH }}>
        <Pressable accessible={false} onPress={() => {}} style={[{ width: "100%", maxWidth: width, maxHeight: "92%", backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, overflow: "hidden" }, shadowLg]}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderColor: C.line }}>
            <T w="s" size={18} style={{ flex: 1 }} numberOfLines={1}>{title}</T>
            <IconBtn kind="ghost" icon="x" label="Close" size={40} onPress={onClose} />
          </View>
          <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20 }}>{children}</ScrollView>
          {footer ? <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1, borderColor: C.line }}>{footer}</View> : null}
        </Pressable>
      </Pressable>
      <Bubble win />
      <OnScreenKeyboard />
    </Modal>
  );
}

export type Picked = { options: { id: string; modifierId: string; name: string; price: number }[]; unitPrice: number; mods: string; note: string; qty?: number };
// edit: a cart line being changed (its options start picked, its note is filled in, and the button says Save)
// area: the menu's place on the register (option W): the options open there, big for touch, and the cart stays in view; without it, a window
// step: an item picked in a combo; no quantity, and the button goes on to the next choice
// onRemove: a cart line being changed can be taken off the cart from here (Remove item, as the web POS)
export function ModPicker({ name, basePrice, data, money, onDone, edit, area, step, onRemove }: { name: string; basePrice: number; data: ModData; money: (n: number) => string; onDone: (r: Picked | null) => void; edit?: { options: { id: string; modifierId?: string }[]; note?: string; qty?: number };
  area?: { left: number; top: number; width: number; cover?: number }; step?: boolean; onRemove?: () => void }) {
  const links = data.links.map(l => ({ ...l, opts: data.options.filter(o => o.modifierId === l.modifierId) }));
  const [sel, setSel] = useState<Record<string, number>[]>(() => links.map(l => { const m: Record<string, number> = {};
    if (edit) { edit.options.forEach(o => { if (l.opts.some(y => y.id === o.id) && (!o.modifierId || o.modifierId === l.modifierId)) m[o.id] = (m[o.id] || 0) + 1; }); return m; }
    (l.defaults || []).forEach(id => { if (l.opts.some(o => o.id === id)) m[id] = 1; }); return m; }));
  const [note, setNote] = useState(edit?.note || ""), [err, setErr] = useState(""), [qty, setQty] = useState(edit?.qty || 1);   // editing a cart line starts at its quantity
  const cnt = (gi: number) => Object.values(sel[gi]).reduce((a, n) => a + n, 0);
  const units = (gi: number) => links[gi].opts.flatMap(o => Array(sel[gi][o.id] || 0).fill(o) as ModOpt[]);
  const price = () => { let t = basePrice; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(o => { if (free > 0) free--; else t += o.price; }); }); return t; };
  const tap = (gi: number, o: ModOpt, d = 1) => {
    const l = links[gi], mx = +(l.max || 0), n = (sel[gi][o.id] || 0);
    setSel(s => s.map((m, j) => {
      if (j !== gi) return m;
      if (mx === 1) return n ? {} : { [o.id]: 1 };                                   // one choice: tapping another swaps it
      if (!l.multi) { if (n) { const { [o.id]: _, ...rest } = m; return rest; } return mx && cnt(gi) >= mx ? m : { ...m, [o.id]: 1 }; }
      const v = n + d; if (d > 0 && mx && cnt(gi) >= mx) return m;
      if (v <= 0) { const { [o.id]: _, ...rest } = m; return rest; } return { ...m, [o.id]: v };
    }));
    setErr("");
  };
  const ok = () => {
    const bad = links.findIndex((l, gi) => cnt(gi) < +(l.min || 0));
    if (bad >= 0) return setErr(`${data.groups[links[bad].modifierId]?.name || "Options"}: ${modRule(links[bad]).toLowerCase()}`);
    const chosen: Picked["options"] = []; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(o => { const c = free > 0 ? 0 : o.price; if (free > 0) free--; chosen.push({ id: o.id, modifierId: l.modifierId, name: o.name, price: c }); }); });
    const tally: { name: string; n: number }[] = []; chosen.forEach(o => { const t = tally.find(y => y.name === o.name); if (t) t.n++; else tally.push({ name: o.name, n: 1 }); });
    onDone({ options: chosen, unitPrice: +price().toFixed(3), mods: tally.map(t => (t.n > 1 ? t.n + "× " : "") + t.name).join(", "), note: note.trim(), qty });
  };
  const kbH = useKbHeight();
  if (area) {
    const cols = 4, gap = 10, tw = Math.floor((area.width - 36 - gap * (cols - 1)) / cols);
    return (
      <>
        {/* the cart stays in view but can't be changed while the options are open */}
        {area.cover ? <Pressable accessibilityRole="button" accessibilityLabel="Close options" onPress={() => onDone(null)} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: area.cover, zIndex: 29 }} /> : null}
        <View style={{ position: "absolute", left: area.left, top: area.top, right: 0, bottom: kbH, backgroundColor: C.menuBg, zIndex: 30 }}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 12, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line }}>
            <View style={{ flex: 1 }}><T w="s" size={17} numberOfLines={1}>{name}</T>{step ? null : <T size={13} color={C.mut}>{money(basePrice)}</T>}</View>
            <IconBtn icon="x" label="Close" iconSize={22} onPress={() => onDone(null)} />
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingTop: 12 }} showsVerticalScrollIndicator={false}>
            {links.map((l, gi) => (
              <View key={l.modifierId} style={{ marginBottom: 14 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <T w="s" size={15}>{data.groups[l.modifierId]?.name || "Options"}</T>
                  <Pill text={modRule(l)} tone={+(l.min || 0) ? "bad" : "gray"} />
                  {+(l.free || 0) ? <T size={13} color={C.mut}>{l.free} free</T> : null}
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
                  {l.opts.map(o => { const n = sel[gi][o.id] || 0, mx = +(l.max || 0), full = mx > 1 && cnt(gi) >= mx && !n, dis = o.oos || full, rep = l.multi && mx !== 1;
                    return (
                      <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={o.name + (n ? ", " + n + " picked" : "")} disabled={dis && !n} onPress={() => tap(gi, o)}
                        style={({ pressed }) => ({ ...tileSurface(pressed, !!n), width: tw, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center", opacity: dis && !n ? 0.45 : 1 })}>
                        <T w="m" size={14} numberOfLines={2} style={{ paddingRight: n ? 26 : 0 }}>{o.name}</T>
                        <T size={12.5} color={o.oos ? C.warn : C.mut}>{o.oos ? "Out of stock" : o.price ? "+" + money(o.price) : "Free"}</T>
                        {n ? <View style={{ position: "absolute", top: rep ? -10 : 8, right: rep ? -10 : 10, minWidth: rep ? 30 : 24, height: rep ? 30 : 24, borderRadius: 15, backgroundColor: C.brand600, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
                          {rep ? <T w="s" size={15} color={C.onBrand}>{n}</T> : <Icon name="check" size={15} color={C.onBrand} />}</View> : null}
                        {n && rep ? <IconBtn icon="minus" label={"One less " + o.name} hitSlop={6} size={36} iconSize={16} onPress={() => tap(gi, o, -1)} style={{ position: "absolute", right: 8, bottom: 8, borderRadius: 18 }} /> : null}
                      </Pressable>); })}
                </View>
              </View>))}
          </ScrollView>
          {err ? <T size={14} color={C.bad} style={{ paddingHorizontal: 18, paddingBottom: 6 }}>{err}</T> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line }}>
            <Input value={note} onChangeText={setNote} placeholder="Note for this item" accessibilityLabel="Item note" height={56} size={14} style={{ flex: 1, paddingHorizontal: 16 }} />
            {onRemove ? <RemoveBtn onPress={onRemove} /> : null}
            {step ? null : <Stepper value={qty} onLess={() => setQty(q => Math.max(1, q - 1))} onMore={() => setQty(q => Math.min(99, q + 1))} lessLabel="One less" moreLabel="One more" w={56} h={56} iconSize={22} color={C.brand} size={16} />}
            <Btn kind="primary" height={56} style={{ paddingHorizontal: 24 }} onPress={ok}>
              <T w="s" size={16} color={C.onBrand}>{step ? (price() ? "Next · +" + money(price()) : "Next") : (edit ? "Save · " : "Add · ") + money(price() * qty)}</T></Btn>
          </View>
        </View>
      </>
    );
  }
  return (
    <Sheet title={name} onClose={() => onDone(null)} footer={<>
      <T size={13} color={C.bad} style={{ flex: 1 }}>{err}</T>
      {onRemove ? <RemoveBtn onPress={onRemove} h={48} /> : null}
      <Btn label="Cancel" height={48} onPress={() => onDone(null)} />
      <Btn kind="primary" height={48} label={edit ? "Save · " + money(price()) : "Add · " + money(price())} onPress={ok} />
    </>}>
      {links.map((l, gi) => (
        <View key={l.modifierId} style={{ marginBottom: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 10 }}>
            <T w="s" size={15}>{data.groups[l.modifierId]?.name || "Options"}</T>
            <T size={12} color={+(l.min || 0) ? C.bad : C.mut}>{modRule(l)}</T>
            {+(l.free || 0) ? <T size={12} color={C.mut}>{l.free} free</T> : null}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {l.opts.map(o => { const n = sel[gi][o.id] || 0, mx = +(l.max || 0), full = mx > 1 && cnt(gi) >= mx && !n, dis = o.oos || full;
              return (
                <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={o.name + (n ? ", " + n + " picked" : "")} disabled={dis && !n} onPress={() => tap(gi, o)}
                  style={({ pressed }) => ({ ...tileSurface(pressed, !!n), width: 140, height: 96, padding: 10, justifyContent: "space-between", opacity: dis && !n ? 0.45 : 1 })}>
                  <T w={n ? "s" : "m"} size={14} numberOfLines={2} color={n ? C.brand600 : C.ink} style={{ paddingRight: n ? 22 : 0 }}>{o.name}</T>
                  <T size={12} color={o.oos ? C.warn : C.mut} style={{ paddingRight: n && l.multi && mx !== 1 ? 40 : 0 }}>{o.oos ? "Out of stock" : o.price ? "+" + money(o.price) : ""}</T>
                  {n ? <Count n={l.multi && mx !== 1 ? n : "✓"} tone="brand" style={{ position: "absolute", top: 6, right: 6, paddingHorizontal: 5 }} /> : null}
                  {n && l.multi && mx !== 1 ? <IconBtn icon="minus" label={"One less " + o.name} hitSlop={6} size={36} iconSize={16} onPress={() => tap(gi, o, -1)} style={{ position: "absolute", right: 6, bottom: 6, borderRadius: 18 }} /> : null}
                </Pressable>); })}
          </View>
        </View>))}
      <T w="s" size={15} style={{ marginBottom: 8 }}>Item note</T>
      <Input value={note} onChangeText={setNote} multiline placeholder="No onions, extra spicy…" accessibilityLabel="Item note" height={64} />
    </Sheet>
  );
}

/* ---------- a combo's choices (Catalog → Combos): each group's items, as many as it picks; a group of one item is included ---------- */
export type ComboPick = { groupId: string; productId: string; name: string; extra: number };
export type ComboPicked = { picks: ComboPick[]; qty: number; note: string };
// more: an item of the combo has modifiers, asked next (the button says Next instead of Add)
export function ComboPicker({ name, basePrice, groups, money, onDone, area, edit, more }: { name: string; basePrice: number; groups: ComboGroupAt[]; money: (n: number) => string; onDone: (r: ComboPicked | null) => void; more?: boolean;
  area: { left: number; top: number; width: number; cover?: number }; edit?: { picks: { groupId: string; productId: string }[]; note?: string; qty?: number } }) {
  // a group with one item in stock and one to pick starts picked; editing a line starts with its picks
  const [sel, setSel] = useState<Record<string, number>[]>(() => groups.map(g => { const m: Record<string, number> = {};
    if (edit) { edit.picks.forEach(k => { if (k.groupId === g.id && g.items.some(i => i.productId === k.productId && !i.oos)) m[k.productId] = (m[k.productId] || 0) + 1; }); return m; }
    const ok = g.items.filter(i => !i.oos); if (ok.length === 1 && g.pick === 1) m[ok[0].productId] = 1; return m; }));
  const [note, setNote] = useState(edit?.note || ""), [err, setErr] = useState(""), [qty, setQty] = useState(edit?.qty || 1);
  const cnt = (gi: number) => Object.values(sel[gi]).reduce((a, n) => a + n, 0);
  const extra = () => groups.reduce((a, g, gi) => a + g.items.reduce((b, i) => b + (sel[gi][i.productId] || 0) * i.extra, 0), 0);
  const tap = (gi: number, id: string, d = 1) => { const g = groups[gi], n = sel[gi][id] || 0;
    setSel(s => s.map((m, j) => { if (j !== gi) return m;
      if (g.pick === 1) return n ? {} : { [id]: 1 };   // one to pick: tapping another swaps it
      const v = n + d; if (d > 0 && cnt(gi) >= g.pick) return m;
      if (v <= 0) { const { [id]: _, ...rest } = m; return rest; } return { ...m, [id]: v }; }));
    setErr(""); };
  const ok = () => { const bad = groups.findIndex((g, gi) => cnt(gi) < g.pick); if (bad >= 0) return setErr(groups[bad].name + ": choose " + groups[bad].pick);
    const picks: ComboPick[] = []; groups.forEach((g, gi) => g.items.forEach(i => { for (let k = 0; k < (sel[gi][i.productId] || 0); k++) picks.push({ groupId: g.id, productId: i.productId, name: i.name, extra: i.extra }); }));
    onDone({ picks, qty, note: note.trim() }); };
  const kbH = useKbHeight(), cols = 4, gap = 10, tw = Math.floor((area.width - 36 - gap * (cols - 1)) / cols);
  return (
    <>
      {area.cover ? <Pressable accessibilityRole="button" accessibilityLabel="Close combo" onPress={() => onDone(null)} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: area.cover, zIndex: 29 }} /> : null}
      <View style={{ position: "absolute", left: area.left, top: area.top, right: 0, bottom: kbH, backgroundColor: C.menuBg, zIndex: 30 }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 12, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line }}>
          <View style={{ flex: 1 }}><T w="s" size={17} numberOfLines={1}>{name}</T><T size={13} color={C.mut}>Combo · {money(basePrice)}</T></View>
          <IconBtn icon="x" label="Close" iconSize={22} onPress={() => onDone(null)} />
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingTop: 12 }} showsVerticalScrollIndicator={false}>
          {groups.map((g, gi) => { const full = cnt(gi) >= g.pick, rep = g.pick > 1;
            return (
              <View key={g.id} style={{ marginBottom: 14 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <T w="s" size={15}>{g.name}</T>
                  <Pill text={"Choose " + g.pick} tone={full ? "gray" : "bad"} />
                  {rep ? <T size={13} color={C.mut}>{cnt(gi)} of {g.pick}</T> : null}
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
                  {g.items.map(i => { const n = sel[gi][i.productId] || 0, dis = i.oos || (rep && full && !n);
                    return (
                      <Pressable key={i.productId} accessibilityRole="button" accessibilityLabel={i.name + (n ? ", " + n + " picked" : "")} disabled={dis && !n} onPress={() => tap(gi, i.productId)}
                        style={({ pressed }) => ({ ...tileSurface(pressed, !!n), width: tw, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center", opacity: dis && !n ? 0.45 : 1 })}>
                        <T w="m" size={14} numberOfLines={2} style={{ paddingRight: n ? 26 : 0 }}>{i.name}</T>
                        <T size={12.5} color={i.oos ? C.warn : C.mut}>{i.oos ? "Out of stock" : i.extra ? "+" + money(i.extra) : "Included"}</T>
                        {n ? <View style={{ position: "absolute", top: rep ? -10 : 8, right: rep ? -10 : 10, minWidth: rep ? 30 : 24, height: rep ? 30 : 24, borderRadius: 15, backgroundColor: C.brand600, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
                          {rep ? <T w="s" size={15} color={C.onBrand}>{n}</T> : <Icon name="check" size={15} color={C.onBrand} />}</View> : null}
                        {n && rep ? <IconBtn icon="minus" label={"One less " + i.name} hitSlop={6} size={36} iconSize={16} onPress={() => tap(gi, i.productId, -1)} style={{ position: "absolute", right: 8, bottom: 8, borderRadius: 18 }} /> : null}
                      </Pressable>); })}
                </View>
              </View>); })}
        </ScrollView>
        {err ? <T size={14} color={C.bad} style={{ paddingHorizontal: 18, paddingBottom: 6 }}>{err}</T> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line }}>
          <Input value={note} onChangeText={setNote} placeholder="Note for this combo" accessibilityLabel="Combo note" height={56} size={14} style={{ flex: 1, paddingHorizontal: 16 }} />
          <Stepper value={qty} onLess={() => setQty(q => Math.max(1, q - 1))} onMore={() => setQty(q => Math.min(99, q + 1))} lessLabel="One less" moreLabel="One more" w={56} h={56} iconSize={22} color={C.brand} size={16} />
          <Btn kind="primary" height={56} style={{ paddingHorizontal: 24 }} onPress={ok}>
            <T w="s" size={16} color={C.onBrand}>{(more ? "Next · " : edit ? "Save · " : "Add · ") + money((basePrice + extra()) * qty)}</T></Btn>
        </View>
      </View>
    </>
  );
}

export function VariantPicker({ name, setName, list, money, onDone }: { name: string; setName?: string; list: { name: string; price: number; id: string; oos?: boolean }[]; money: (n: number) => string; onDone: (id: string | null) => void }) {
  return (
    <Sheet title={name} onClose={() => onDone(null)} width={620}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 10 }}><T w="s" size={15}>{setName || "Choose a variant"}</T><T size={12} color={C.mut}>Choose 1</T></View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {list.map(v => <Pressable key={v.id} accessibilityRole="button" disabled={v.oos} onPress={() => onDone(v.id)}
          style={({ pressed }) => ({ ...tileSurface(pressed), width: 170, height: 96, padding: 14, justifyContent: "space-between", opacity: v.oos ? 0.45 : 1 })}>
          <T w="s" size={15}>{v.name}</T><T w="m" size={14} color={v.oos ? C.warn : C.brand} style={{ fontVariant: ["tabular-nums"] }}>{v.oos ? "Out of stock" : money(v.price)}</T></Pressable>)}
      </View>
    </Sheet>
  );
}

// a number typed on the pad: open price, discount, opening cash…
export function NumberAsk({ title, initial = "", money, onDone }: { title: string; initial?: string; money?: (n: number) => string; onDone: (v: number | null) => void }) {
  const [v, setV] = useState(initial);
  const key = (k: string) => setV(s => k === "c" ? "" : k === "b" ? s.slice(0, -1) : s.length > 9 ? s : s === "0" ? k : s + k);
  return (
    <Sheet title={title} onClose={() => onDone(null)} width={380} footer={<>
      <Btn label="Cancel" height={48} style={{ flex: 1 }} onPress={() => onDone(null)} />
      <Btn kind="primary" height={48} style={{ flex: 1 }} label="OK" disabled={v === "" || isNaN(+v)} onPress={() => onDone(+v)} />
    </>}>
      <View style={{ alignItems: "center", gap: 14 }}>
        <AmountBox><T w="s" size={26}>{v === "" ? " " : money && !v.endsWith(".") ? money(+v) : v}</T></AmountBox>
        <Pad onKey={key} size={76} />
        <Btn kind="ghost" label="." height={40} onPress={() => setV(s => (s.includes(".") ? s : (s || "0") + "."))} />
      </View>
    </Sheet>
  );
}

// Remove item (red, with a bin): takes the line off the cart, in the note and options windows (as the web POS)
const RemoveBtn = ({ onPress, h = 56 }: { onPress: () => void; h?: number }) =>
  <Btn kind="danger" height={h} onPress={onPress} style={{ flexDirection: "row", gap: 8, paddingHorizontal: 18 }}><Icon name="trash" size={20} color={C.onBrand} /><T w="s" size={h > 50 ? 16 : 15} color={C.onBrand}>Remove item</T></Btn>;

// a cart line's note (printed on the kitchen ticket); the line's discount is the item discount window (Pops.tsx ItemDiscWin, from the line's Discount button)
// area: the cart's place on the register (option G): the cart column turns into the note editor and the menu stays as it is; without it, a window
// canRemove: Remove item shows (a line with nothing sent to the kitchen yet, as the web POS); it answers { remove: true }
export type LineEdit = { note: string; remove?: boolean };
export function LineExtras({ name, unit, note, money, onDone, area, canRemove }: { name: string; unit: number; note?: string; money: (n: number) => string; onDone: (r: LineEdit | null) => void; area?: { top: number; width: number }; canRemove?: boolean }) {
  const [n, setN] = useState(note || ""), kbH = useKbHeight();
  const save = () => onDone({ note: n.trim() });
  const remove = canRemove ? <RemoveBtn onPress={() => onDone({ note: n.trim(), remove: true })} h={area ? 52 : 48} /> : null;
  if (area) return (
    <View style={{ position: "absolute", left: 0, top: area.top, width: area.width, bottom: kbH, backgroundColor: C.card, borderRightWidth: 1, borderColor: C.line, zIndex: 30 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}>
        <View style={{ flex: 1 }}><T w="s" size={16} numberOfLines={1}>{"Note · " + name}</T><T size={13} color={C.mut}>{money(unit)} each</T></View>
        <IconBtn icon="x" label="Back to the cart" size={44} onPress={() => onDone(null)} />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Input value={n} onChangeText={setN} multiline autoFocus placeholder="Item note: no onions, extra spicy…" accessibilityLabel="Item note" height={120} size={14} />
      </ScrollView>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: C.line }}>
        {remove}{remove ? <View style={{ flex: 1 }} /> : null}
        <Btn kind="primary" height={52} style={{ paddingHorizontal: 30 }} onPress={save}><T w="s" size={16} color={C.onBrand}>Save</T></Btn>
      </View>
    </View>
  );
  return (
    <Sheet title={"Note · " + name} onClose={() => onDone(null)} footer={<>{remove}<View style={{ flex: 1 }} /><Btn label="Cancel" height={48} onPress={() => onDone(null)} /><Btn kind="primary" height={48} label="Save" onPress={save} /></>}>
      <Input value={n} onChangeText={setN} multiline placeholder="No onions, extra spicy…" accessibilityLabel="Item note" height={64} />
    </Sheet>
  );
}
