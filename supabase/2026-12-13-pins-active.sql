-- PIN hashes only for active staff (13 December 2026)
--
-- skwyd_pins() also gave tablets the PIN hashes of employees switched off (active = false), so a deactivated
-- employee could still sign in on a POS. The POS apps now skip them too; this stops sending the hashes at all.

create or replace function public.skwyd_pins() returns table (id text, pin_hash text)
language sql stable security definer set search_path = public as $$
  select u.id, u.pin_hash from public.staff_users u
  where coalesce(public.staff_role(), '') in ('owner', 'admin', 'cashier')   -- 'cashier' is an activated POS tablet
    and u.company_id = public.skwyd_company()
    and u.pin_hash is not null and not coalesce(u.deleted, false) and u.active is not false $$;
revoke all on function public.skwyd_pins() from public;
grant execute on function public.skwyd_pins() to anon, authenticated;   -- tablets call with the anon key and their device key
