// The Next.js build makes a page for each back-office address listed in ta/src/paths.ts. A page added to App.tsx (or a list page
// added to skwyd/crud/configs.tsx) but not to that list would open only from inside the app, so the build stops and says which.
import { existsSync, readFileSync } from "node:fs";
const src = f => readFileSync(new URL("../../ta/src/" + f, import.meta.url), "utf8");
const list = (text, name) => [...(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\];`).exec(text)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map(m => m[1]);
const paths = src("paths.ts");
const app = [...src("App.tsx").matchAll(/path="\/([a-z-]+)"/g)].map(m => m[1]);
const crudSrc = src("skwyd/crud/configs.tsx"), crud = [...crudSrc.slice(crudSrc.indexOf("export const CRUD:")).matchAll(/^ {2}"?([a-z][a-z-]*)"?: ?\{/gm)].map(m => m[1]);
const diff = (a, b) => a.filter(x => !b.includes(x));
const bad = [
  ...diff(app, list(paths, "PAGE_ROUTES")).map(x => `/${x} is in App.tsx but not in PAGE_ROUTES`),
  ...diff(list(paths, "PAGE_ROUTES"), app).map(x => `/${x} is in PAGE_ROUTES but not in App.tsx`),
  ...diff(crud, list(paths, "CRUD_ROUTES")).map(x => `/${x} is in CRUD (configs.tsx) but not in CRUD_ROUTES`),
  ...diff(list(paths, "CRUD_ROUTES"), crud).map(x => `/${x} is in CRUD_ROUTES but not in CRUD (configs.tsx)`),
];
// pages moved to Next.js (src/app/_pages/moved.ts): each has its own page and is still a back-office address
const all = ["PAGE_ROUTES", "RPT_ROUTES", "DOC_ROUTES", "CRUD_ROUTES"].flatMap(n => list(paths, n));
for (const m of list(readFileSync(new URL("../src/app/_pages/moved.ts", import.meta.url), "utf8"), "MOVED")) {
  if (!existsSync(new URL(`../src/app/${m}/page.tsx`, import.meta.url))) bad.push(`/${m} is in MOVED but src/app/${m}/page.tsx is missing`);
  if (!all.includes(m)) bad.push(`/${m} is in MOVED but not in ta/src/paths.ts`);
}
if (!app.length || !crud.length) bad.push("couldn't read the routes from App.tsx or configs.tsx");
if (bad.length) { console.error("The back office's addresses don't add up:\n  " + bad.join("\n  ")); process.exit(1); }
