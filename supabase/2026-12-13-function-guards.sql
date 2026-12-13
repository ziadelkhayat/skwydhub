-- Function guards (13 December 2026)
--
-- A review of every function that runs with the owner's rights and that anyone, or any signed-in user,
-- can call found two that don't check the caller. Online-ordering customers sign in, so "signed in"
-- doesn't mean staff.
--
-- 1. skwyd_inv_next_ref / slick_inv_next_ref hand out the next inventory document number (PO-, TR-, ...).
--    Any signed-in user, an online customer included, could call them and use up numbers, leaving gaps.
--    Staff still need to call them: the inventory document trigger runs with the caller's rights. So
--    they now refuse callers from the apps who aren't staff or a POS device. The server and other
--    functions running with the owner's rights are unaffected.
-- 2. skwyd_loyalty_issue / slick_loyalty_issue turn a customer's points into rewards. Any signed-in user
--    could run them for any customer. Only skwyd_loyalty_info / slick_loyalty_info call them, and those
--    run with the owner's rights, so the apps don't need to call them directly.
--
-- Also gives skwyd_hm (reads "HH:MM") a fixed search path, as Supabase's security check asks.

create or replace function public.skwyd_inv_next_ref(p_kind text, p_reason text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if public.staff_role() is null
     and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') in ('anon', 'authenticated') then
    raise exception 'Not allowed';
  end if;
  return case p_kind
    when 'quantity'   then 'QA-'  || lpad(nextval('inv_doc_qa')::text, 6, '0')
    when 'cost'       then 'CA-'  || lpad(nextval('inv_doc_ca')::text, 6, '0')
    when 'spot'       then case when p_reason = 'count' then 'IC-' || lpad(nextval('inv_doc_ic')::text, 6, '0') else 'SP-' || lpad(nextval('inv_doc_sp')::text, 6, '0') end
    when 'production' then 'PRD-' || lpad(nextval('inv_doc_pr')::text, 6, '0')
    when 'purchase'   then 'PO-'  || lpad(nextval('inv_doc_po')::text, 6, '0')
    when 'torder'     then 'TO-'  || lpad(nextval('inv_doc_to')::text, 6, '0')
    when 'transfer'   then 'TR-'  || lpad(nextval('inv_doc_tr')::text, 6, '0')
    else                   'CS-'  || lpad(nextval('inv_doc_cs')::text, 6, '0') end;
end $function$;

-- the old name gives the same numbers
create or replace function public.slick_inv_next_ref(p_kind text, p_reason text)
 returns text
 language sql
 security definer
 set search_path to 'public'
as $function$ select public.skwyd_inv_next_ref(p_kind, p_reason) $function$;

revoke all on function public.skwyd_inv_next_ref(text, text) from public, anon;
revoke all on function public.slick_inv_next_ref(text, text) from public, anon;
grant execute on function public.skwyd_inv_next_ref(text, text) to authenticated, service_role;
grant execute on function public.slick_inv_next_ref(text, text) to authenticated, service_role;

revoke all on function public.skwyd_loyalty_issue(text) from public, anon, authenticated;
revoke all on function public.slick_loyalty_issue(text) from public, anon, authenticated;
grant execute on function public.skwyd_loyalty_issue(text) to service_role;
grant execute on function public.slick_loyalty_issue(text) to service_role;

alter function public.skwyd_hm(text) set search_path = pg_catalog;
