// The ordering page's state for the screens below it (useOrder() reads it).
import type { ReactNode } from "react";
import { Ctx, useOrderState } from "./store";
import type { Menu } from "./types";

export function OrderProvider({ m, children }: { m: Menu; children: ReactNode }) { const s = useOrderState(m); return <Ctx.Provider value={s}>{children}</Ctx.Provider>; }
