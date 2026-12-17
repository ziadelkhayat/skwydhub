// next/link for the portal (react-router, hash addresses)
import * as React from "react";
import { Link as RLink } from "react-router";
import { useBase, withBase } from "./base";

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | { pathname?: string; query?: Record<string, string> };
  prefetch?: boolean; replace?: boolean; scroll?: boolean; shallow?: boolean; legacyBehavior?: boolean; passHref?: boolean;
};

const Link = React.forwardRef<HTMLAnchorElement, Props>(function Link({ href, prefetch: _p, replace, scroll: _s, shallow: _sh, legacyBehavior: _l, passHref: _ph, children, ...rest }, ref) {
  const base = useBase();
  const h = typeof href === "string" ? href : (href.pathname || "") + (href.query ? "?" + new URLSearchParams(href.query) : "");
  if (/^(https?:|mailto:|tel:)/.test(h)) return <a ref={ref} href={h} {...rest}>{children}</a>;
  if (h.startsWith("#")) return <a ref={ref} href={h} {...rest} onClick={e => { rest.onClick?.(e); if (e.defaultPrevented) return; e.preventDefault(); document.getElementById(h.slice(1))?.scrollIntoView({ behavior: "smooth" }); }}>{children}</a>;
  return <RLink ref={ref} to={withBase(base, h)} replace={replace} {...rest}>{children}</RLink>;
});
export default Link;
