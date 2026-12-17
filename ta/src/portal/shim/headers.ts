// next/headers for the portal: cookies are read in the browser
export async function cookies() {
  const all = Object.fromEntries(document.cookie.split("; ").filter(Boolean).map(c => { const i = c.indexOf("="); return [decodeURIComponent(c.slice(0, i)), decodeURIComponent(c.slice(i + 1))]; }));
  return { get: (k: string) => (k in all ? { name: k, value: all[k] } : undefined) };
}
