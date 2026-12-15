import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View } from "react-native";
import "../lib/driveTask";   // the Driver app's background location task must be defined when the app's code loads
import { TeamProvider } from "../lib/team";
import { InsightsApp } from "../ui/Insights";
import { C, isDark, loadTheme, themeLoaded, useThemeTick } from "../lib/theme";

export default function Layout() {
  useThemeTick();   // the theme changed (the choice, or the phone switched Light / Dark): draw again with the new colours
  const [themed, setThemed] = useState(themeLoaded());
  useEffect(() => { loadTheme().then(() => setThemed(true)); }, []);   // the saved Light / Dark / System choice, before the first screen
  const [ok] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  if (!ok || !themed) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  // EXPO_PUBLIC_SKWYD_APP=insights: the owner's app (its own sign-in and data); team and driver share the employee sign-in
  if (process.env.EXPO_PUBLIC_SKWYD_APP === "insights") return <><StatusBar style={isDark() ? "light" : "dark"} /><InsightsApp /></>;
  return (
    <TeamProvider driver={process.env.EXPO_PUBLIC_SKWYD_APP === "driver"}>
      <StatusBar style={isDark() ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, animation: "none", contentStyle: { backgroundColor: C.bg } }} />
    </TeamProvider>
  );
}
