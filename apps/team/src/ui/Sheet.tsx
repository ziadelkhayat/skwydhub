// A window over the screen (Tremor Dialog), no animation.
import { Modal, Pressable, ScrollView, View } from "react-native";
import { C, R, shadowLg } from "../lib/theme";
import { Divider, IconBtn, T } from "./kit";

export function Sheet({ title, onClose, width = 680, children, footer }: { title: string; onClose: () => void; width?: number; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose}>
      <Pressable accessible={false} accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: C.scrim, alignItems: "center", justifyContent: "center", padding: 12 }}>
        <Pressable accessible={false} onPress={() => {}} style={{ width: "100%", maxWidth: width, maxHeight: "92%", backgroundColor: C.surface, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, overflow: "hidden", ...shadowLg }}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 16 }}>
            <T w="s" size={18} style={{ flex: 1 }} numberOfLines={1}>{title}</T>
            <IconBtn kind="ghost" icon="x" label="Close" size={40} onPress={onClose} />
          </View>
          <Divider />
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 20 }}>{children}</ScrollView>
          {footer ? <><Divider /><View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingVertical: 14 }}>{footer}</View></> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
