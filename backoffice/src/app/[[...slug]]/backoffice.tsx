"use client";
// The whole back office (ta/src/root.tsx), as the Vite entry renders it. Loaded only in the browser (client.tsx).
import { Root } from "@/root";
import { pathRoutes } from "@/lib/route";
import { start } from "@/start";

// the shared code finds the site's files (flags, icons) under the base path (ta/src/lib/base.ts)
(globalThis as { skwydBase?: string }).skwydBase = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/";
// real addresses (/next/orders) instead of the Vite build's hash routes (#/orders)
pathRoutes();
start();

export default function BackOffice() {
  return <Root />;
}
