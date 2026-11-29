-- 2026-11-29: functions that only work for a signed-in person (they check auth.uid() or are back-office only):
-- signed-out callers (anon, including the POS's device key) can no longer run them; signed-in users keep access
do $$
declare f text;
begin
  foreach f in array array[
    'skwyd_inv_next_ref(text,text)','slick_inv_next_ref(text,text)',
    'skwyd_wipe_branch_orders(text)','slick_wipe_branch_orders(text)',
    'skwyd_gift_adjust(text,numeric,text)','slick_gift_adjust(text,numeric,text)',
    'skwyd_loyalty_adjust(text,numeric,text)','slick_loyalty_adjust(text,numeric,text)',
    'skwyd_my_orders(text)','slick_my_orders(text)',
    'skwyd_my_points()','slick_my_points()',
    'skwyd_activate_device(text)','slick_activate_device(text)',
    'skwyd_claim_login()','staff_role_user()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
