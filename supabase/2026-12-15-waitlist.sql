-- Walk-in waitlist: when the tables are full, the register puts walk-ins on a list (Tables → Waitlist) with their party and the wait
-- they were told, calls them when a table is ready, then seats them or marks that they left. A walk-in is a row of reservations:
-- source 'walkin', at = when they joined the list, status 'waiting' → 'seated' or 'left'. The portal's Reservations page shows
-- them under Walk-ins, with the average wait. Run after 2026-12-14-reservations.sql. Safe to run twice.
begin;

alter table public.reservations add column if not exists quoted integer;               -- minutes of wait the guest was told
alter table public.reservations add column if not exists called_at timestamp with time zone;   -- when they were told their table is ready
alter table public.reservations drop constraint if exists reservations_status;
alter table public.reservations add constraint reservations_status check (status in ('booked', 'seated', 'no_show', 'cancelled', 'waiting', 'left'));
alter table public.reservations drop constraint if exists reservations_quoted;
alter table public.reservations add constraint reservations_quoted check (quoted is null or quoted between 0 and 600);

-- as before (the store is the business's own, the tables tidied, when they sat down), and back on the waitlist clears when they sat down
create or replace function public.skwyd_reservation_check() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.branches b where b.id = new.branch_id and b.company_id = new.company_id) then
    raise exception 'Pick one of your stores' using errcode = '23514';
  end if;
  new.tables := coalesce((select array_agg(distinct btrim(t)) from unnest(new.tables) t where btrim(coalesce(t, '')) <> ''), '{}');
  -- when they sat down: the time the register sent (it may have been offline), or now; back to booked or waiting clears it
  if new.status = 'seated' and (new.seated_at is null or (tg_op = 'UPDATE' and old.status is distinct from 'seated' and new.seated_at is not distinct from old.seated_at)) then new.seated_at := now(); end if;
  if new.status in ('booked', 'waiting') then new.seated_at := null; end if;
  return new;
end $$;
revoke all on function public.skwyd_reservation_check() from public, anon, authenticated;

commit;
