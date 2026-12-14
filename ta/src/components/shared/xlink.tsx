// A link inside a page: in the back office it opens in this window (as in the Foodics Console);
// elsewhere in this window when it stays on the same page (a list and its records), otherwise in a new window.
import * as React from "react";
import { inPlace, samePage } from "@/lib/util";

export function XLink({ to, onClick, children, ...p }: Omit<React.ComponentProps<"a">, "href"> & { to: string }) {
  return <a href={"#" + to} {...p} onClick={e => { onClick?.(e); if (e.defaultPrevented) return;
    if (!inPlace() && !samePage(to)) { e.preventDefault(); window.open(location.pathname + location.search + "#" + to, "_blank", "noopener"); } }}>{children}</a>;
}
