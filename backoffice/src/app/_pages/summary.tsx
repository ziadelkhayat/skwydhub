"use client";
import dynamic from "next/dynamic";

// the Summary (ta/src/skwyd/pages/Dashboard.tsx), in the browser only like the rest of the back office
export const Summary = dynamic(() => import("@/skwyd/pages/Dashboard"), { ssr: false });
