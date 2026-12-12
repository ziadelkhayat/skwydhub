-- Staff PIN hashes, step 1 of 2. Today anyone signed in to the back office (agents included) can read every
-- employee's PIN hash, and a 4–6 digit PIN is found from its hash in seconds. Only owners, admins and the POS
-- tablets (which check PINs offline) need them.
--   * staff_users.has_pin tells the back office who has a PIN without the hash
--   * skwyd_pins() gives the hashes of the caller's business to owners, admins and activated tablets only
-- The apps now read staff rows without pin_hash and get the hashes from skwyd_pins().
-- Step 2 (2026-12-12-staff-pins-lock.sql) stops reading pin_hash directly; apply it once every tablet runs the new app.
-- Safe to run again.

begin;

alter table public.staff_users add column if not exists has_pin boolean generated always as (pin_hash is not null) stored;

create or replace function public.skwyd_pins() returns table (id text, pin_hash text)
language sql stable security definer set search_path = public as $$
  select u.id, u.pin_hash from public.staff_users u
  where coalesce(public.staff_role(), '') in ('owner', 'admin', 'cashier')   -- 'cashier' is an activated POS tablet
    and u.company_id = public.skwyd_company()
    and u.pin_hash is not null and not coalesce(u.deleted, false) $$;
revoke all on function public.skwyd_pins() from public;
grant execute on function public.skwyd_pins() to anon, authenticated;   -- tablets call with the anon key and their device key

commit;
