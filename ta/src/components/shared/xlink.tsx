// A link inside a page: opens in this window when it stays on the same page (a list and its records),
// otherwise in a new window so the page you are on stays open.
import * as React from "react";
import { samePage } from "@/lib/util";
import { go, pageHref } from "@/lib/route";

export function XLink({ to, onClick, children, ...p }: Omit<React.ComponentProps<"a">, "href"> & { to: string }) {
  return <a href={pageHref(to)} {...p} onClick={e => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); if (samePage(to)) go(to); else window.open(pageHref(to), "_blank", "noopener"); }}>{children}</a>;
}
