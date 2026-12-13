-- Device activation codes, step 1 of 2. Today any staff login (agents, POS tablets) can read the 6-digit code of every
-- device waiting to be activated, and use it to register a phone or tablet of their own as one of the business's tills.
-- Only owners and admins (who create devices and read the code out to the person setting one up) need them.
--   * skwyd_device_codes(): the codes of the caller's business, to owners and admins only
-- The back office reads devices without code / key_hash and gets codes from it; the POS apps never read them.
-- Step 2 is in 2026-12-13-tablet-lock.sql (once every tablet runs the new POS app). Safe to run again.

begin;

create or replace function public.skwyd_device_codes() returns table (id text, code text)
language sql stable security definer set search_path = public as $$
  select d.id, d.code from public.devices d
  where coalesce(public.staff_role(), '') in ('owner', 'admin') and d.company_id = public.skwyd_company() and d.code is not null $$;
revoke all on function public.skwyd_device_codes() from public, anon;   -- Supabase grants new functions to anon by default
grant execute on function public.skwyd_device_codes() to authenticated;

commit;
