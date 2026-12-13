-- Rename step 2: drop the old slick_ names.
-- NOT APPLIED YET: waiting until every device runs the new app.
-- Step 1 (2026-12-13-skwyd-names.sql) gave every slick_ function a skwyd_ twin and moved
-- every caller in the database and the apps to the skwyd_ names. Run this only once every
-- POS tablet and team phone has an app built from that change: older builds call slick_
-- names, and builds from before 6 December send the device key only as x-slick-device.
-- The PIN salt "slick:" is not a name and stays (every saved PIN hash was made with it).
begin;

drop function if exists
  public.slick_company(), public.slick_company_locks(), public.slick_device_id(),
  public.slick_is_platform_admin(), public.slick_my_subscription(), public.slick_my_view(),
  public.slick_pa_all_invoices(), public.slick_pa_check(), public.slick_pa_create_company(jsonb),
  public.slick_pa_create_invoice(text, integer, jsonb, text), public.slick_pa_invoices(text),
  public.slick_pa_mark_paid(text, text, text), public.slick_pa_overview(),
  public.slick_pa_save_products(jsonb), public.slick_pa_save_settings(jsonb),
  public.slick_pa_update_subscription(text, jsonb), public.slick_pa_view_as(text),
  public.slick_pa_void_invoice(text), public.slick_signup_company(), public.slick_signup_prepare(),
  public.slick_stop_view(), public.slick_sub_auto_invoice(), public.slick_sub_device_guard(),
  public.slick_sub_locked(text), public.slick_sub_make_invoice(text, integer, jsonb, text, boolean),
  public.slick_sub_order_guard(), public.slick_sub_quote(text, text), public.slick_sub_state(text),
  public.slick_sub_warehouse_guard(), public.slick_view_company();

-- the device key is read only from x-skwyd-device
create or replace function public.skwyd_device_id()
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select d.id::text from public.devices d
  where d.key_hash is not null
    and d.key_hash = encode(extensions.digest(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-skwyd-device', ''), 'sha256'), 'hex')
    and d.activated_at is not null and coalesce(d.deleted, false) = false
  limit 1;
$function$;

commit;
