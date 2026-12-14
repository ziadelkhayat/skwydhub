-- Drops the old slick_* database functions that nothing calls any more, and the two slick_* views that only they read.
-- Each has a skwyd_* replacement, which the back office and the apps call. Checked on 13 December 2026: none of these
-- is called by the code (ta, apps/pos, apps/team, functions), by a trigger, a policy, a view, a column default, the cron job,
-- or by any function that is still in use. The slick_* functions that are still used are kept: slick_pa_* (admin),
-- slick_sub_* (billing and its guards), slick_signup_*, slick_company, slick_company_locks, slick_device_id,
-- slick_is_platform_admin, slick_my_subscription, slick_my_view, slick_stop_view and slick_view_company.
-- No cascade: if anything still depends on one of these, the drop fails and nothing changes. Safe to run twice.
begin;
drop function if exists public.slick_activate_device(p_code text);
drop function if exists public.slick_activate_device_key(p_code text);
drop function if exists public.slick_claim_login();
drop function if exists public.slick_close_inv_doc(p_id text, p_by text);
drop function if exists public.slick_company_of(j jsonb);
drop function if exists public.slick_coupon_counts();
drop function if exists public.slick_coupon_find(p_code text);
drop function if exists public.slick_coupon_use(p_coupon text, p_order text);
drop function if exists public.slick_customers(p_q text, p_filter text, p_sort text, p_limit integer, p_offset integer);
drop function if exists public.slick_dashboard(p_day date, p_days integer, p_branches text[], p_brand text, p_tz text, p_cut integer);
drop function if exists public.slick_device_ok();
drop function if exists public.slick_doc_action(p_id text, p_action text, p_by text, p_lines jsonb);
drop function if exists public.slick_gift_adjust(p_code text, p_amount numeric, p_note text);
drop function if exists public.slick_gift_issue(p_code text, p_gift_card_id text, p_name text, p_amount numeric, p_order text, p_branch text, p_customer text);
drop function if exists public.slick_gift_redeem(p_code text, p_amount numeric, p_order text);
drop function if exists public.slick_gift_info(p_code text);
drop function if exists public.slick_gift_norm(p text);
drop function if exists public.slick_inv_history(p_from timestamp with time zone, p_to timestamp with time zone, p_loc text, p_item text);
drop function if exists public.slick_inv_next_ref(p_kind text, p_reason text);
drop function if exists public.slick_inventory(p_branches text[]);
drop function if exists public.slick_item_recipe(p products, li jsonb);
drop function if exists public.slick_items_tax(p_items jsonb, p_discount numeric);
drop function if exists public.slick_kitchen(p_day date, p_days integer, p_branches text[], p_brand text, p_tz text, p_cut integer);
drop function if exists public.slick_loyalty_adjust(p_customer text, p_points numeric, p_note text);
drop function if exists public.slick_loyalty_info(p_customer text, p_phone text);
drop function if exists public.slick_loyalty_issue(p_customer text);
drop function if exists public.slick_loyalty_cfg(p_company text);
drop function if exists public.slick_move(p_loc text, p_item text, p_delta numeric, p_by text, p_batch text, p_note text);
drop function if exists public.slick_my_orders(p_brand text);
drop function if exists public.slick_my_points();
drop function if exists public.slick_norm_phone(p text);
drop function if exists public.slick_order_usage(p_items jsonb, p_type text);
drop function if exists public.slick_public_settings(p_brand text);
drop function if exists public.slick_ref_prefix(ch text);
drop function if exists public.slick_set_user_password(p_user uuid, p_password text);
drop function if exists public.slick_stock_all();
drop function if exists public.slick_stock_items(p_order text, p_items jsonb, p_mode text);
drop function if exists public.slick_stock_levels(p_branch text);
drop function if exists public.slick_tax_inclusive();
drop function if exists public.slick_default_company();
drop function if exists public.slick_wipe_branch_orders(p_branch text);
-- the views only slick_activate_device_key read (the tables are skwyd_act_fails and skwyd_rt)
drop view if exists public.slick_act_fails;
drop view if exists public.slick_rt;
commit;
