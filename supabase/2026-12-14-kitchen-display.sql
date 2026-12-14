-- Kitchen display (the POS web app on a device of type KDS, Manage → Devices; stations in Manage → Kitchen Flows).
-- orders.kds holds each station's progress on the order, keyed by station ("all" for a screen showing every item):
--   { "<station>": { "done": { "<line key>": qty done, … }, "at": time of the last bump, "voids": voided lines already seen } }
-- A screen sends only its own station's entry; the database merges it into the others, so two stations bumping the same
-- order at once never undo each other. A station sent as null is removed (Recall of an order no station has started).
-- Safe to run twice.
begin;

alter table public.orders add column if not exists kds jsonb not null default '{}'::jsonb;

create or replace function public.skwyd_order_kds()
returns trigger language plpgsql set search_path = public as $$
begin
  new.kds := jsonb_strip_nulls(coalesce(old.kds, '{}'::jsonb) || coalesce(new.kds, '{}'::jsonb));
  return new;
end $$;
revoke all on function public.skwyd_order_kds() from public, anon, authenticated;
drop trigger if exists skwyd_order_kds on public.orders;
create trigger skwyd_order_kds before update of kds on public.orders
  for each row when (new.kds is distinct from old.kds) execute function public.skwyd_order_kds();

commit;
