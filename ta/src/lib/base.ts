// Where the site's own files are served from, ending in "/": Vite's base (import.meta.env.BASE_URL), or under Next.js
// (backoffice/) the base path its entry sets in globalThis.skwydBase before the first render.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const base = (): string => (import.meta as any).env?.BASE_URL ?? (globalThis as any).skwydBase ?? "/";
