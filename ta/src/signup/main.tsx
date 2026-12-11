// Free-trial sign-up (signup.html, at /signup): a new business and its owner's login, then the account number.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import Signup from "./Signup";

createRoot(document.getElementById("root")!).render(<StrictMode><Signup /></StrictMode>);
