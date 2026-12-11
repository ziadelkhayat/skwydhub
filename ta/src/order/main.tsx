// Online ordering (order-app.html): the customer's menu, basket, checkout, account and order tracking for one brand.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
