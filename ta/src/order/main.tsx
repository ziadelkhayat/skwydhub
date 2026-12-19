// Online ordering (order-app.html): the customer's menu, basket, checkout, account and order tracking for one brand.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import App from "./App";
import "@fontsource-variable/quicksand";   // the font of the whole system (Quicksand), kept with the app so it also works offline

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
