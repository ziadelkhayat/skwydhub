"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// store-lib.ts: helpers of store.tsx (kept apart so that file exports only components)
import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext } from "react";
import { type Col, type Data, type Row } from "./db";

export type Phase = "boot" | "activate" | "ready";

export type Store = {
  phase: Phase; S: Data; device: Row | null; branch: Row | null; online: boolean;
  cashier: Row | null; setCashier: (u: Row | null) => void;
  sb: SupabaseClient | null; reload: () => void; restart: () => void;
  // a change made on the register: on screen at once, sent to the server in order (now, or when back online)
  write: (col: Col, id: string, data: Record<string, any>, op?: "set" | "update" | "delete") => void;
  pending: number; failed: number;
  retry: () => void;   // the writes the server refused are sent again
};

export const Ctx = createContext<Store>(null as any);

export const useStore = () => useContext(Ctx);
