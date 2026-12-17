import path from "node:path";
import type { NextConfig } from "next";

// The back office in Next.js, step 1 (Next.js "migrating from Vite" guide): the whole Vite back office runs as a
// single-page app inside one catch-all route, with its own router, so every page works from day one. Pages then move to
// Next.js routes one at a time. The code is shared with the Vite pages in ta/ (POS, online ordering, tracking, sign-up),
// so it stays in ta/src and is imported from there (@/ → ../ta/src, see tsconfig.json).
const nextConfig: NextConfig = {
  output: "export",                      // static files, as the Vite build: Cloudflare Pages hosts them as before
  basePath: process.env.NEXT_BASE_PATH || "",   // "/next" when built next to the Vite site (scripts/build-web.sh)
  env: { NEXT_PUBLIC_BASE_PATH: process.env.NEXT_BASE_PATH || "" },
  images: { unoptimized: true },         // no image server with a static export
  turbopack: {
    root: path.join(import.meta.dirname, ".."),   // the repo: ta/src is outside this folder
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
