"use client";
// The back office's frame (ta/src/root.tsx: theme, sign-in, menu and header), kept in the layout for every page.
// Loaded only in the browser (client.tsx). The page inside is the one Next.js picked for the address.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { FollowRouter } from "@/lib/follow-router";
import { pathRoutes, setNavigate } from "@/lib/route";
import { Root } from "@/root";
import { start } from "@/start";

// the shared code finds the site's files (flags, icons) under the base path (ta/src/lib/base.ts)
(globalThis as { skwydBase?: string }).skwydBase = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/";
// real addresses (/next/orders) instead of the Vite build's hash routes (#/orders)
pathRoutes();
start();

// react-router, as the shared pages use it, following Next.js's router: links and navigate() become Next.js navigations
function NextRouter({ children }: { children: ReactNode }) {
  const pathname = usePathname(), params = useSearchParams(), router = useRouter(), q = params.toString();
  useEffect(() => setNavigate(router.push), [router]);
  return <FollowRouter pathname={pathname} search={q ? "?" + q : ""} push={router.push} replace={router.replace}>{children}</FollowRouter>;
}

export default function BackOffice({ children }: { children: ReactNode }) {
  return <Root Router={NextRouter}>{children}</Root>;
}
