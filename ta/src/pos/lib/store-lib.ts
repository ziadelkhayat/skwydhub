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
  // deep: objects in the data are merged key by key into what the server has when it's sent (null removes a key), so a shared
  // document (the tags, a device's settings) only gets the part this register changed
  write: (col: Col, id: string, data: Record<string, any>, op?: "set" | "update" | "delete", deep?: boolean) => void;
  pending: number; failed: number;
  fresh: boolean;   // the orders and registers have come from the server since the app opened (not only the copy kept on the tablet)
  retry: () => void;   // the writes the server refused are sent again
};

export const Ctx = createContext<Store>(null as any);

export const useStore = () => useContext(Ctx);
