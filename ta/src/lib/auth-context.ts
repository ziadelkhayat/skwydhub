// Who is signed in, read with useAuth() under AuthProvider (auth.tsx).
import { createContext, useContext } from "react";
export type Staff = { userId: string; name: string; email?: string; phone?: string; role: string | null; roleId?: string | null; companyId?: string | null; viewAs?: any; locked?: boolean };
export type Auth = { staff: Staff | null; loading: boolean; message: string; signOut: () => Promise<void>; reload: () => Promise<void> };
export const Ctx = createContext<Auth>({ staff: null, loading: true, message: "", signOut: async () => {}, reload: async () => {} });
export const useAuth = () => useContext(Ctx);
