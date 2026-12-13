import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Screen } from "../lib/screen";
import { StoreProvider } from "../lib/store";
import { C, isDark, loadTheme, themeLoaded, useThemeTick } from "../lib/theme";

export default function Layout() {
  const [ok] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  // the saved theme (Light, Dark or System) is read with the fonts, so the first screen is drawn in it
  const [themed, setThemed] = useState(themeLoaded());
  useEffect(() => { loadTheme().then(() => setThemed(true)); }, []);
  useThemeTick();
  if (!ok || !themed) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <StoreProvider>
      <StatusBar style={isDark() ? "light" : "dark"} />
      <Screen><Stack screenOptions={{ headerShown: false, animation: "none", contentStyle: { backgroundColor: C.bg } }} /></Screen>
    </StoreProvider>
  );
}
