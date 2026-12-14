-- Drop 7 functions that nothing calls any more: newer code does each job.
--   skwyd_activate_device         -> skwyd_activate_device_key (POS sign-in)
--   skwyd_coupon_find, coupon_use -> skwyd_coupon_check + the skwyd_order_coupons / skwyd_coupon_release order triggers
--   skwyd_inventory               -> the inventory report is worked out in the browser (ta/src/skwyd/pages/inv-lib.ts)
--   skwyd_stock_levels            -> skwyd_stock_all / skwyd_stock_items
--   skwyd_team_clock              -> skwyd_team_punch (works offline and keeps the punch time)
--   skwyd_tax_inclusive           -> the apps read settings.company.taxInclusive themselves
-- The old definitions are in schema-live-2026-12-12.sql (under their slick_ names) and the 2026-12-13 migrations.
drop function if exists public.skwyd_activate_device(text);
drop function if exists public.skwyd_coupon_find(text);
drop function if exists public.skwyd_coupon_use(text, text);
drop function if exists public.skwyd_inventory(text[]);
drop function if exists public.skwyd_stock_levels(text);
drop function if exists public.skwyd_team_clock(double precision, double precision, double precision);
drop function if exists public.skwyd_tax_inclusive();
