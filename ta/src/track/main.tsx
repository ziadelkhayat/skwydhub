// Order tracking and rating (track.html, opened at order.skwydhub.com/track/<private link>): where the delivery is, the driver on a map, and rating the driver and the order.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import Track from "./Track";
import "@fontsource-variable/quicksand";   // the font of the whole system (Quicksand), kept with the app so it also works offline

const mq = matchMedia("(prefers-color-scheme: dark)");
mq.addEventListener("change", e => document.documentElement.classList.toggle("dark", e.matches));
createRoot(document.getElementById("root")!).render(<StrictMode><Track /></StrictMode>);
