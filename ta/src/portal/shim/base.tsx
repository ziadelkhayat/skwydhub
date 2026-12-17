// Each Tremor template lives under its own address in the portal (/dashboard, /insights, …). Its code keeps
// its own absolute links ("/overview"); Link and useRouter add the section's base, usePathname takes it off.
import { createContext, useContext } from "react";

export const BaseCtx = createContext("");
export const useBase = () => useContext(BaseCtx);
export const withBase = (base: string, href: string) =>
  !href.startsWith("/") || href.startsWith("//") || href === base || href.startsWith(base + "/") ? href : (base + (href === "/" ? "" : href)) || "/";
