// The Skwyd Hub admin, loaded only on the admin address (kept apart from main.tsx).
import { lazy } from "react";
export const AdminApp = lazy(() => import("./skwyd/admin/AdminApp"));
