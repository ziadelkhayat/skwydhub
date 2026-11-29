// Leaflet, loaded from unpkg on first use (same version and tiles as the current portal), so no package is added
let p: Promise<any> | null = null;
export function loadLeaflet(): Promise<any> {
  if ((window as any).L) return Promise.resolve((window as any).L);
  return p ||= new Promise((res, rej) => {
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.appendChild(css);
    const s = document.createElement("script"); s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; s.onload = () => res((window as any).L); s.onerror = () => { p = null; rej(new Error("Map couldn't load. Check the internet connection.")); };
    document.head.appendChild(s);
  });
}
export const LB: [number, number] = [33.89, 35.52];
export const ZCOL = ["#3b82f6", "#1f8a4c", "#c2410c", "#2c5fb8", "#b91c5c", "#0f766e", "#a16207", "#7a5af8"];
export function baseMap(L: any, el: HTMLElement) {
  // no zoom animation: leaving the page while a zoom runs made Leaflet throw (_leaflet_pos of a removed map); a size check after leaving is skipped
  const m = L.map(el, { zoomAnimation: false, markerZoomAnimation: false }).setView(LB, 11);
  const rm = m.remove.bind(m), inv = m.invalidateSize.bind(m); let gone = false;
  m.remove = () => { gone = true; return rm(); };
  m.invalidateSize = (...a: any[]) => (gone ? m : inv(...a));
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
  return m;
}
