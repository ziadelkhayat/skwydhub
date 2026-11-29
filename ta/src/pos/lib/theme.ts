// The POS theme, kept on this device: Light, Dark, or System (follows the tablet's setting)
export type PosTheme = "light" | "dark" | "system";
const KEY = "skwyd_pos_theme";
export const getTheme = (): PosTheme => { try { const v = localStorage.getItem(KEY); return v === "dark" || v === "system" ? v : "light"; } catch { return "light"; } };
const mq = () => (typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null);
export const applyTheme = (t: PosTheme = getTheme()) => { const dark = t === "dark" || (t === "system" && !!mq()?.matches); document.documentElement.classList.toggle("dark", dark); document.documentElement.style.colorScheme = dark ? "dark" : "light"; };
export const setTheme = (t: PosTheme) => { try { localStorage.setItem(KEY, t); } catch { /* */ } applyTheme(t); };
// System: follow the tablet when it switches
mq()?.addEventListener?.("change", () => { if (getTheme() === "system") applyTheme("system"); });
