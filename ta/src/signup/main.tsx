// Free-trial sign-up (signup.html, at /signup): a new business and its owner's login, then the account number.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import Signup from "./Signup";
import "@fontsource-variable/quicksand";   // the font of the whole system (Quicksand), kept with the app so it also works offline

createRoot(document.getElementById("root")!).render(<StrictMode><Signup /></StrictMode>);
