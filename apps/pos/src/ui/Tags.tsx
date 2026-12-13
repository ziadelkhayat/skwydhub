// Order tags (Manage → Tags, type Order): picked on the register, saved on the order (settings "tags" on.order[orderId]).
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import type { Data } from "../lib/db";
import { C } from "../lib/theme";
import { Btn, T } from "./kit";
import { Icon } from "./Icon";

export const tagDoc = (S: Data) => (S.settings.find(x => x.id === "tags") || {}) as any;
export const orderTags = (S: Data) => (tagDoc(S).list || []).filter((t: any) => t.type === "order" && !t.deleted) as { id: string; name: string }[];
const DOT = ["#F79009", "#EE46BC", "#F04438", "#3B82F6", "#12B76A", "#7A5AF8", "#6B7280", "#0BA5EC"];
// Tags (option A): a list under the Tags button, a colour dot and a tick on each row; Done keeps the ticks, a tap outside leaves the tags as they were
export function TagsPop({ S, init, maxH, onDone }: { S: Data; init: string[]; maxH: number; onDone: (ids: string[] | null) => void }) {
  const l = orderTags(S), [sel, setSel] = useState(init);
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 }}>
        <T w="s" size={16} style={{ flex: 1 }}>Tags</T>
      </View>
      {!l.length ? <T color={C.mut} style={{ padding: 12 }}>No order tags yet. Add them in the back office under Manage → Tags.</T> :
      <ScrollView style={{ maxHeight: Math.max(170, maxH) }}>
        {l.map((t, i) => { const on = sel.includes(t.id), dot = (t as any).color || DOT[i % DOT.length]; return (
          <Pressable key={t.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setSel(v => (on ? v.filter(y => y !== t.id) : [...v, t.id]))}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: C.line2, backgroundColor: pressed ? C.bg2 : C.surface })}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: dot }} />
            <T w="m" size={16} style={{ flex: 1 }} numberOfLines={1}>{t.name}</T>
            <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: on ? 0 : 1.5, borderColor: C.field, backgroundColor: on ? C.brand600 : C.surface, alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={15} color="#fff" /> : null}</View>
          </Pressable>); })}
      </ScrollView>}
      <View style={{ padding: 8, paddingTop: 10 }}><Btn kind="primary" height={52} label="Done" onPress={() => onDone(sel)} /></View>
    </View>
  );
}
