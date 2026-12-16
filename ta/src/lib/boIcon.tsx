// Shared Tremor parts are used by the POS and online ordering too: the back office (html.bo) shows
// Material icons like the Foodics Console, everything else keeps the Remix ones.
import type { ComponentType } from "react";

type P = { className?: string; "aria-hidden"?: boolean | "true" | "false"; style?: React.CSSProperties; onClick?: React.MouseEventHandler };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function boIcon(ri: ComponentType<any>, md: ComponentType<any>): ComponentType<P & Record<string, unknown>> {
  function BoIcon(p: P & Record<string, unknown>) {
    const C = typeof document !== "undefined" && document.documentElement.classList.contains("bo") ? md : ri;
    return <C {...p} />;
  }
  return BoIcon;
}
