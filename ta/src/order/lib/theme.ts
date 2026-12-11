// The brand's look (Web Ordering → Appearance): colour, light / dark / warm background, tab icon. Tremor's blue is the brand colour (see .order-app in index.css).
import { lsSet } from "./data";
import type { Menu, Theme } from "./types";

export function lum(hex?: string) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ""); if (!m) return 0;
  const c = [1, 2, 3].map(i => { const v = parseInt(m[i], 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export const accOf = (t?: Theme) => (/^#[\da-f]{6}$/i.test(t?.accent || "") ? (t!.accent as string) : "#185fa5");
const dq = matchMedia("(prefers-color-scheme: dark)");
export const isDark = (t?: Theme) => t?.bg === "dark" || (t?.bg === "auto" && dq.matches);

/** the brand's logo, else its first letter on the brand colour (tab icon, home-screen icon) */
export function appIcon(m: Menu, size: number) {
  const t = m.cfg.theme || {}; if (t.logo) return t.logo;
  const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d"); if (!x) return "";
  x.fillStyle = accOf(t); x.fillRect(0, 0, size, size); x.fillStyle = lum(accOf(t)) > 0.45 ? "#16151c" : "#fff";
  x.font = `600 ${Math.round(size * 0.5)}px Inter, system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText((m.brand.name.trim()[0] || "·").toUpperCase(), size / 2, size / 2 + size * 0.03); return c.toDataURL("image/png");
}

export function applyTheme(m: Menu) {
  const t = m.cfg.theme || {}, r = document.documentElement, acc = accOf(t), dk = isDark(t);
  r.style.setProperty("--acc", acc); r.classList.toggle("lightacc", lum(acc) > 0.45);
  r.classList.toggle("dark", dk); r.classList.toggle("warm", t.bg === "warm");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", acc);
  document.title = m.brand.name + " · Order online";
  try { let fl = document.querySelector<HTMLLinkElement>('link[rel="icon"]'); if (!fl) { fl = document.createElement("link"); fl.rel = "icon"; document.head.appendChild(fl); } fl.href = appIcon(m, 64); } catch { /* no canvas */ }
  lsSet("skwyd_last_brand", m.brand.id); lsSet("skwyd_splash_" + m.brand.id, { acc, dark: dk, logo: t.logo || "", name: m.brand.name });
}
export const onSchemeChange = (f: () => void) => { dq.addEventListener?.("change", f); return () => dq.removeEventListener?.("change", f); };
