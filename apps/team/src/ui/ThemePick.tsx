// The Theme choice (as the POS's): Light, Dark or System (follows the phone), from a button in the app's header.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { C, getTheme, setTheme, type TeamTheme } from "../lib/theme";
import { Icon } from "./Icon";
import { IconBtn, T, tileSurface } from "./kit";
import { Sheet } from "./Sheet";

const LBL: Record<TeamTheme, string> = { light: "Light", dark: "Dark", system: "System" };
const ICON: Record<TeamTheme, string> = { light: "sun", dark: "moon", system: "device" };
const SUB: Record<TeamTheme, string> = { light: "Always light", dark: "Always dark", system: "The same as your phone" };

/** the header button: shows the current choice and opens the window with the three */
export function ThemeBtn({ size = 36 }: { size?: number }) {
  const [open, setOpen] = useState(false), cur = getTheme();
  return <>
    <IconBtn icon={ICON[cur]} label={"Theme · " + LBL[cur]} size={size} iconSize={18} onPress={() => setOpen(true)} />
    {open ? <Sheet title="Theme" width={420} onClose={() => setOpen(false)}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Theme" style={{ gap: 8 }}>{(["light", "dark", "system"] as TeamTheme[]).map(k => { const on = k === cur;
        return <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={LBL[k]} onPress={() => setTheme(k)}
          style={({ pressed }) => [tileSurface(pressed, on), { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }]}>
          <Icon name={ICON[k]} size={22} color={on ? C.brand : C.ink2} />
          <View style={{ flex: 1 }}><T w="s">{LBL[k]}</T><T size={13} color={on ? C.mutStrong : C.mut}>{SUB[k]}</T></View>
          {on ? <Icon name="check" size={18} color={C.brand} sw={2.2} /> : null}
        </Pressable>; })}</View>
    </Sheet> : null}
  </>;
}
