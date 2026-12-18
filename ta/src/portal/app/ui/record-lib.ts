// Record pages (item, modifier, inventory item, supplier, device): inside a tab, blocks drop their left title column.
// InfoSlot is the card's title row, where a block whose title the card already shows puts its info icon.
import { createContext } from "react";
export const FlatCtx = createContext<string | null>(null);
export const InfoSlot = createContext<HTMLElement | null>(null);
