// The register's held orders and the reason window (Discount, Notes, Charges and Retrieve are the popovers in Pops.tsx).
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Btn, Input, T, tileSurface } from "./kit";
import { Sheet } from "./Pickers";

export type Held = { id: string; n: number; at: string; total: number; data: any };

// a reason picked from a list (Manage → Reasons), or written
export function ReasonAsk({ title, reasons, ok = "OK", onDone }: { title: string; reasons: string[]; ok?: string; onDone: (r: string | null) => void }) {
  const [r, setR] = useState(""), [other, setOther] = useState(""), why = r === "_other" ? other.trim() : r;
  return (
    <Sheet title={title} width={560} onClose={() => onDone(null)} footer={<><View style={{ flex: 1 }} /><Btn label="Cancel" height={48} onPress={() => onDone(null)} /><Btn kind="primary" height={48} label={ok} disabled={!why} onPress={() => onDone(why)} /></>}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{[...reasons, "_other"].map(x => (
        <Pressable key={x} accessibilityRole="radio" accessibilityState={{ checked: r === x }} onPress={() => setR(x)} style={({ pressed }) => [tileSurface(pressed, r === x), { paddingHorizontal: 14, height: 44, justifyContent: "center" }]}>
          <T w="m">{x === "_other" ? "Other…" : x}</T></Pressable>))}</View>
      {r === "_other" ? <Input value={other} onChangeText={setOther} placeholder="Write the reason" accessibilityLabel="Reason" style={{ marginTop: 12 }} /> : null}
    </Sheet>
  );
}
