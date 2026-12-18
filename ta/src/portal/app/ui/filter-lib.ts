// The fields of a list's filter panel and how a row is matched against what was applied.
export type PanelField<T> = { id: string; label: string; type: "text" | "choice" | "date" | "after"; ph?: string; options?: [string, string][]; get: (r: T) => unknown };
export type PanelValues = Record<string, string | string[]>;
export function matches<T>(r: T, fields: PanelField<T>[], v: PanelValues) {
  return fields.every(f => {
    const want = v[f.id]; if (!want || (Array.isArray(want) && !want.length)) return true;
    const got = f.get(r), list = (Array.isArray(got) ? got : [got]).map(x => String(x ?? ""));
    if (f.type === "after") return list.some(x => !!x && x.slice(0, 10) >= String(want));
    if (f.type === "date") return list.some(x => x.slice(0, 10) === String(want));
    if (f.type === "text") { const q = String(want).trim().toLowerCase(); return !q || list.some(x => x.toLowerCase().includes(q)); }
    return (want as string[]).some(w => list.includes(w));
  });
}
