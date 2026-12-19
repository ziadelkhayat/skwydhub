// next/font and geist/font for the portal: the fonts load from Google Fonts (index.html); these give the class names
type F = { className: string; variable: string; style: { fontFamily: string } };
const mk = (family: string, cls: string): F => ({ className: cls, variable: cls, style: { fontFamily: family } });
export const Inter = (_o?: unknown) => mk("Quicksand Variable", "font-inter");   // portal: the whole system uses Quicksand
export const GeistSans = mk("Quicksand Variable", "font-geist");
export const GeistMono = mk("Geist Mono", "font-geist-mono");
// Next gives `variable` as a class that only defines a CSS variable; the template then picks the font with it.
// Here the sans font is the default (class font-geist) and the mono one is only used where a class asks for it.
export default function localFont(o: { src?: unknown; variable?: string; weight?: string }) {
  return String(o.variable || "").includes("mono") ? { ...GeistMono, variable: "" } : GeistSans;
}
