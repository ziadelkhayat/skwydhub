"use client";
import dynamic from "next/dynamic";

// Orders and one order (ta/src/skwyd/pages), in the browser only like the rest of the back office
export const Orders = dynamic(() => import("@/skwyd/pages/Orders"), { ssr: false });
export const Order = dynamic(() => import("@/skwyd/pages/OrderPage"), { ssr: false });
