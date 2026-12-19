"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The POS web app (Tremor). Packaged as the Android POS with Capacitor; also opens in a browser (dev.pos.skwydhub.com).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import { StoreProvider } from "./lib/store";
import { PosApp } from "./ui/PosApp";
import { applyTheme } from "./lib/theme";
import "@fontsource-variable/quicksand";   // the font of the whole system (Quicksand), kept with the app so it also works offline

applyTheme();   // Light, Dark or System, as set in Home

// The POS runs as an Android app on 16:10 tablets (1280 × 800). In a browser (testing only) it is laid out at exactly that size and
// then scaled to fit the window (a phone, a laptop), so it looks just as it does on the tablet; the frame is the box every full-screen
// window and pop-up fills (the transform makes it so). Everything is drawn a little smaller (zoom) so more fits on the tablet.
const Z = 0.9; document.documentElement.style.zoom = String(Z);
const TW = 1280, TH = 800;
if (!(window as any).Capacitor?.isNativePlatform?.()) {
  const fit = () => {
    const k = Math.min(innerWidth / TW, innerHeight / TH);   // the tablet's screen scaled into the window
    Object.assign(document.body.style, { width: TW / Z + "px", height: TH / Z + "px", margin: "0", position: "relative",
      left: (innerWidth - TW * k) / 2 / Z + "px", top: (innerHeight - TH * k) / 2 / Z + "px", transform: `scale(${k})`, transformOrigin: "0 0" });
    document.documentElement.style.background = "#111827"; document.documentElement.style.overflow = "hidden";
  };
  fit(); addEventListener("resize", fit);
}

createRoot(document.getElementById("root")!).render(<StrictMode><StoreProvider><PosApp /></StoreProvider></StrictMode>);
