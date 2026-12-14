-- Table reservations: a booking for a store at a time, for a party, on one or more of its tables (Manage → Stores → Sections & Tables,
-- kept by name). Booked in the portal (Reservations) or on the register; the register shows the next ones on its tables and seats them.
-- Same access as customers: any staff member or register of the business reads, adds and changes them; owners and admins delete them.
begin;

create table if not exists public.reservations (
  id text default ('rs_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null primary key,
  company_id text not null,
  branch_id text not null,
  at timestamp with time zone not null,                 -- when the party arrives
  minutes integer default 90 not null,                  -- how long the table is kept for them
  party integer default 2 not null,
  customer_name text,
  phone text,
  tables text[] default '{}'::text[] not null,          -- table names at the store; none yet = any free table
  status text default 'booked' not null,                -- booked, seated, no_show, cancelled
  notes text,
  source text,                                          -- portal, pos, phone…
  order_id text,                                        -- the order opened when they were seated
  seated_at timestamp with time zone,
  created_by text,
  deleted boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint reservations_status check (status in ('booked', 'seated', 'no_show', 'cancelled')),
  constraint reservations_party check (party between 1 and 500),
  constraint reservations_minutes check (minutes between 15 and 720)
);
create index if not exists reservations_branch_at on public.reservations (branch_id, at);
create index if not exists reservations_company on public.reservations (company_id);

-- the store must be one of the business's own
create or replace function public.skwyd_reservation_check() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.branches b where b.id = new.branch_id and b.company_id = new.company_id) then
    raise exception 'Pick one of your stores' using errcode = '23514';
  end if;
  new.tables := coalesce((select array_agg(distinct btrim(t)) from unnest(new.tables) t where btrim(coalesce(t, '')) <> ''), '{}');
  -- when they sat down: the time the register sent (it may have been offline), or now; back to booked clears it
  if new.status = 'seated' and (new.seated_at is null or (tg_op = 'UPDATE' and old.status is distinct from 'seated' and new.seated_at is not distinct from old.seated_at)) then new.seated_at := now(); end if;
  if new.status = 'booked' then new.seated_at := null; end if;
  return new;
end $$;
revoke all on function public.skwyd_reservation_check() from public, anon, authenticated;

drop trigger if exists a_skwyd_company on public.reservations;
create trigger a_skwyd_company before insert or update of company_id on public.reservations for each row execute function public.skwyd_fill_company();
drop trigger if exists b_skwyd_reservation_check on public.reservations;
create trigger b_skwyd_reservation_check before insert or update on public.reservations for each row execute function public.skwyd_reservation_check();
drop trigger if exists touch_reservations on public.reservations;
create trigger touch_reservations before update on public.reservations for each row execute function public.touch();
drop trigger if exists skwyd_ring on public.reservations;
create trigger skwyd_ring after insert or delete or update on public.reservations for each statement execute function public.skwyd_ring();

alter table public.reservations enable row level security;
drop policy if exists "own company only" on public.reservations;
create policy "own company only" on public.reservations as restrictive for all to public
  using (((select public.skwyd_company()) is null) or (company_id = (select public.skwyd_company())))
  with check (((select public.skwyd_company()) is null) or (company_id = (select public.skwyd_company())));
drop policy if exists "staff read reservations" on public.reservations;
create policy "staff read reservations" on public.reservations as permissive for select to public using ((select public.staff_role()) is not null);
drop policy if exists "staff add reservations" on public.reservations;
create policy "staff add reservations" on public.reservations as permissive for insert to public with check ((select public.staff_role()) is not null);
drop policy if exists "staff edit reservations" on public.reservations;
create policy "staff edit reservations" on public.reservations as permissive for update to public
  using ((select public.staff_role()) is not null) with check ((select public.staff_role()) is not null);
drop policy if exists "admin delete reservations" on public.reservations;
create policy "admin delete reservations" on public.reservations as permissive for delete to public
  using ((select public.staff_role()) = any (array['owner'::text, 'admin'::text]));

grant select, insert, update, delete on table public.reservations to authenticated, anon;
grant all on table public.reservations to service_role;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reservations') then
    execute 'alter publication supabase_realtime add table public.reservations';
  end if;
end $$;

commit;
