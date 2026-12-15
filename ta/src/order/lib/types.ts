// Online ordering (order.skwydhub.com): the shapes of what the page reads and keeps. Same tables and fields as the old order.html.

import type { DayHours, SpecialDay } from "@/lib/hours";
export type { DayHours, SpecialDay };

export type Mode = "delivery" | "takeaway" | "dinein";
export type Prices = Record<string, number | string | false | null | undefined>;

export interface Brand { id: string; name: string; name_ar?: string | null; slug?: string | null }
export interface Branch {
  id: string; name: string; name_ar?: string | null; open_time?: string | null; close_time?: string | null; open?: string; close?: string; active?: boolean | null;
  settings?: { hours?: Record<string, DayHours>; special?: SpecialDay[]; webOff?: boolean; pauseDelivery?: boolean; address?: string; phone?: string } | null;
}
export interface ModLink { modifierId: string; min?: number | string; max?: number | string; free?: number | string; multi?: boolean; excluded?: string[]; offTypes?: string[];
  opts?: Record<string, { off?: string[]; price?: Prices }> }
export interface Variant { name: string; productId?: string; group?: string }
export interface Product {
  id: string; name: string; name_ar?: string | null; price: number | string; description?: string | null; description_ar?: string | null; category_id?: string | null; active?: boolean | null; deleted?: boolean | null;
  pricing_method?: string | null; custom_prices?: Prices | null; inactive_branch_ids?: string[] | null; out_of_stock_branch_ids?: string[] | null;
  modifiers?: ModLink[] | null; sort?: number | null; image_url?: string | null; tax_group?: string | null; variants?: Variant[] | null;
  nutrition?: Record<string, number | string | null> | null; allergens?: string[] | null;
  combo?: { groups?: { id: string; name?: string; pick?: number | string; items?: { productId: string; extra?: number | string }[] }[] } | null;   // a combo's choice groups (Catalog → Combos)
}
export interface Category { id: string; name: string; name_ar?: string | null; sort?: number | null; inactive_branch_ids?: string[] | null; deleted?: boolean | null; channel?: string | null; product_ids?: string[] | null; image_url?: string | null; reference?: string | null }
export interface Zone { id: string; name: string; branch_id: string; fee?: number | string | null; min_order?: number | string | null; eta?: number | string | null; polygon?: [number, number][] | null; active?: boolean | null; deleted?: boolean | null }
export interface ModOption { id: string; modifier_id: string; name: string; name_ar?: string | null; price?: number | string | null; custom_prices?: Prices | null; inactive_branch_ids?: string[] | null; out_of_stock_branch_ids?: string[] | null; sort?: number | null; active?: boolean | null; deleted?: boolean | null }
export interface Tax { id: string; rate?: number | string; inclusive?: boolean | null; order_types?: string[] | null; deleted?: boolean | null }
export interface TaxGroup { id: string; tax_ids?: string[] | null; deleted?: boolean | null }
export interface Promo {
  id: string; name?: string; type?: string; value?: number | string; valueType?: string; maxDiscount?: number | string; minOrder?: number | string; start?: string; end?: string; days?: (number | string)[]; from?: string; to?: string;
  orderTypes?: string[]; branchIds?: string[]; itemIds?: string[]; categoryIds?: string[]; buyQty?: number | string; getQty?: number | string; getPct?: number | string | null; buyIds?: string[]; getIds?: string[];
  freeIds?: string[]; freeQty?: number | string; bundleIds?: string[]; bundlePrice?: number | string; deleted?: boolean; active?: boolean;
}
export interface Pub { decimals: number; currency: string; symbol?: string; currency2?: string; symbol2?: string; rate2?: number | string; decimals2?: number | string; country?: string; countryCode?: string }
export interface BranchCfg { paused?: boolean; prep?: number | string; minPickup?: number | string; address?: string; phone?: string; whatsapp?: string; delivery?: boolean; takeaway?: boolean; dinein?: boolean }
export interface Theme { accent?: string; bg?: string; logo?: string; cover?: string; header?: string; layout?: string; radius?: string }
export interface Cfg {
  enabled?: boolean; tagline?: string; banner?: string; cuisines?: string; footer?: string; gmapsKey?: string;
  social?: { phone?: string; whatsapp?: string; instagram?: string; facebook?: string; tiktok?: string; website?: string };
  theme?: Theme; lang?: "en" | "ar"; modes?: Partial<Record<Mode, boolean>>; branches?: Record<string, BranchCfg>;
  checkout?: { schedule?: boolean; scheduleDays?: number; slot?: number; email?: string; notes?: boolean; terms?: string; whatsapp?: boolean; pay?: { cash?: boolean; card?: boolean } };
  show?: { search?: boolean; desc?: boolean; soldOut?: boolean; cur2?: boolean };
}
// a combo's pick is an option too: id cmb:<group>:<item>…, its item and the item's own options (the server checks and prices them)
export interface Option { id: string; modifierId: string; name: string; price: number; productId?: string; options?: Option[] }
export interface CartLine { productId: string; name: string; price: number; qty: number; options?: Option[]; mods?: string; optPrice?: number; note?: string }
export interface Addr { id: string; label?: string; street?: string; building?: string; floor?: string; door?: string; extra?: string; lat: number; lng: number }
export interface Profile { id: string; first_name?: string | null; last_name?: string | null; nickname?: string | null; dob?: string | null; phone?: string | null; email?: string | null; addresses?: Addr[]; favorites?: string[] }
export interface PastOrder { id?: string; no?: string | number; status?: string; type?: string; branch_id?: string; created_at: string; items?: CartLine[]; total?: number | string; uid?: string; scheduled_at?: string | null;
  driver_name?: string; driver_status?: string; dispatched_at?: string; ready?: boolean; track?: string; picked_at?: string; delivered_at?: string }

/** everything the menu is drawn from, loaded once */
export interface Menu {
  brand: Brand; cfg: Cfg; pub: Pub; promos: Promo[]; branches: Branch[]; cats: Category[]; products: Product[]; zones: Zone[];
  mgroups: Record<string, { name: string; name_ar?: string | null; sort?: number | null }>; mopts: ModOption[]; taxDef: Record<string, { rate: number; inc: boolean; ot: string[] }>; taxGroups: TaxGroup[]; webOff: boolean;
}
