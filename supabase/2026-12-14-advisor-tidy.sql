-- Two database warnings from the Supabase advisors. Safe to run twice.
--   * coupon_uses had the same unique index twice (coupon_uses_once and coupon_uses_order_key, both on
--     company_id, coupon_id, order_id): the second, added by 2026-12-13-coupon-limits.sql, is dropped; that file now names
--     the first, so running it again adds nothing.
--   * skwyd_cut (2026-12-14-daily-summary.sql) gets a fixed search_path, like the other functions.
begin;
drop index if exists public.coupon_uses_order_key;
alter function public.skwyd_cut(text) set search_path = pg_catalog;
commit;
