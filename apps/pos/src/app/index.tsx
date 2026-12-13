// One screen decides what the tablet shows: activation, the PIN sign-in, or the register.
import { ActivityIndicator, View } from "react-native";
import { usePins } from "../lib/pos";
import { useStore } from "../lib/store";
import { C, useThemeTick } from "../lib/theme";
import { Activate } from "../ui/Activate";
import { T } from "../ui/kit";
import { Lock } from "../ui/Lock";
import { Register } from "../ui/Register";
import { AlertBanner, AutoAccept } from "../ui/Alert";
import { OnScreenKeyboard } from "../ui/Keyboard";

export default function Home() {
  const { phase, S, device, cashier, restart } = useStore();
  useThemeTick();   // a theme change redraws the screen in place (the cart and open windows stay)
  if (phase === "activate") return <Activate onDone={restart} />;
  if (phase === "boot" || !device) return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: C.bg }}>
      <ActivityIndicator color={C.brand} /><T color={C.mut}>Loading the register…</T>
    </View>);
  return <View style={{ flex: 1 }}>{usePins(S) && !cashier ? <Lock /> : <Register />}<AutoAccept /><AlertBanner /><OnScreenKeyboard /></View>;
}
