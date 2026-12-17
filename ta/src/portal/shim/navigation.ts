// next/navigation for the portal
import { useLocation, useNavigate, useParams as useRParams, useSearchParams as useRSearch } from "react-router";
import { useBase, withBase } from "./base";

export function usePathname() {
  const { pathname } = useLocation(), base = useBase();
  return base && (pathname === base || pathname.startsWith(base + "/")) ? pathname.slice(base.length) || "/" : pathname;
}
export function useRouter() {
  const nav = useNavigate(), base = useBase();
  return { push: (h: string) => void nav(withBase(base, h)), replace: (h: string) => void nav(withBase(base, h), { replace: true }), back: () => void nav(-1), forward: () => void nav(1), refresh: () => {}, prefetch: () => {} };
}
export function useSearchParams() { return useRSearch()[0]; }
export const useParams = useRParams;
export function redirect(h: string): never { throw new Error("redirect " + h); }
export function notFound(): never { throw new Error("not found"); }
