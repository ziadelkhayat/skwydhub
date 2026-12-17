// The back office's files (icons, country flags, POS sounds) live in ta/public, shared with the Vite pages.
// Copied into public/ before each dev run and build; public/ is not committed.
import { cpSync, rmSync } from "node:fs";
const from = new URL("../../ta/public/", import.meta.url), to = new URL("../public/", import.meta.url);
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
