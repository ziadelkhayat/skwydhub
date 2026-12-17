"use client";
import dynamic from "next/dynamic";

// the back office runs in the browser only, as it did with Vite (Supabase sign-in, local storage, the hash router)
const BackOffice = dynamic(() => import("./backoffice"), { ssr: false });

export function ClientOnly() {
  return <BackOffice />;
}
