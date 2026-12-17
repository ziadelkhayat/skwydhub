"use client";
import dynamic from "next/dynamic";
import type { ReactNode } from "react";

// the back office runs in the browser only, as it did with Vite (Supabase sign-in, local storage)
const BackOffice = dynamic(() => import("./backoffice"), { ssr: false });
// the pages still in react-router (ta/src/App.tsx PageRoutes), shown by the catch-all page and for an unknown address
const Routes = dynamic(() => import("@/App").then(m => m.PageRoutes), { ssr: false });

export function Shell({ children }: { children: ReactNode }) {
  return <BackOffice>{children}</BackOffice>;
}
export function PageRoutes() {
  return <Routes />;
}
