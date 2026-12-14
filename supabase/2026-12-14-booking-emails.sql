-- Booking emails (Reservations → Online Booking → Emails), for bookings made on the ordering page:
--   the customer gets an email when they book, when the store changes the time or party, when it's cancelled, and a reminder before;
--   the store's addresses get a note of each new online booking and of each one the customer cancels.
-- Sent with Resend by the edge function booking-emails (the same RESEND_API_KEY / SUMMARY_FROM secrets as the daily summary).
--
-- The settings document "reservations" gains: mailCustomer (on unless false), remind (hours before, 0 = no reminder, default 3),
-- storeEmails (addresses for the store's notes; none = no notes).
-- The customer's address is their account's email (or the one on their ordering-page profile); a customer who signed in
-- with a phone number only and gave no email gets no emails.
--
-- booking_mail                 the outbox: one row per email to send (server only)
-- skwyd_reservation_mail()     the trigger on reservations that fills it, and wakes the edge function at once
-- skwyd_book_mail_claim()      the emails to send now, with what goes in them (server only)
-- skwyd_book_mail_done()       sent, or failed and tried again later (server only)
-- skwyd_book_mail_test()       the portal's "Send a test": a sample confirmation and store note to the saved store addresses
-- A cron job every 10 minutes sends reminders when they're due and tries failed ones again.
-- Safe to run twice.
begin;

create extension if not exists pg_net;

create table if not exists public.booking_mail (
  id bigserial primary key,
  company_id text not null,
  reservation_id text not null,
  kind text not null check (kind in ('confirm', 'changed', 'cancelled', 'reminder', 'store_new', 'store_cancelled')),
  meta jsonb not null default '{}'::jsonb,
  due_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  tries int not null default 0,
  last_error text,
  created_at timestamptz not null default now()
);
create index if not exists booking_mail_due on public.booking_mail (due_at) where sent_at is null;
create index if not exists booking_mail_res on public.booking_mail (reservation_id);
alter table public.booking_mail enable row level security;   -- no policies: the server only
revoke all on table public.booking_mail from anon, authenticated;
revoke all on sequence public.booking_mail_id_seq from anon, authenticated;

-- the email settings, with their defaults
create or replace function public.skwyd_book_mail_cfg(p_company text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mailCustomer', coalesce((d->>'mailCustomer')::boolean, true),
    'remind', least(48, greatest(0, coalesce(nullif(d->>'remind', '')::int, 3))),
    'storeEmails', to_jsonb(array(select distinct lower(btrim(e)) from jsonb_array_elements_text(case when jsonb_typeof(d->'storeEmails') = 'array' then d->'storeEmails' else '[]' end) e
                                   where btrim(e) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' limit 5)))
  from (select coalesce((select s.data from public.settings s where s.id = 'reservations' and s.company_id = p_company limit 1), '{}'::jsonb) d) x;
$$;
revoke all on function public.skwyd_book_mail_cfg(text) from public, anon, authenticated;

-- wake the edge function now (the cron job catches anything this misses)
create or replace function public.skwyd_book_mail_wake() returns void language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(url := 'https://akrezmxgtorkuwxxctyk.supabase.co/functions/v1/booking-emails', body := '{"run":"outbox"}'::jsonb,
                        headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 30000);
exception when others then null;   -- no pg_net here (a local copy): the cron job sends them
end $$;
revoke all on function public.skwyd_book_mail_wake() from public, anon, authenticated;

-- on an online booking (web_user set): what to send when it's made, changed, cancelled or removed
create or replace function public.skwyd_reservation_mail() returns trigger language plpgsql security definer set search_path = public as $$
declare c jsonb; cust boolean; store boolean; rem int; now_ boolean := false;
begin
  if new.web_user is null then return null; end if;
  c := skwyd_book_mail_cfg(new.company_id);
  cust := (c->>'mailCustomer')::boolean; store := jsonb_array_length(c->'storeEmails') > 0; rem := (c->>'remind')::int;

  if tg_op = 'INSERT' then
    if new.status <> 'booked' or new.deleted then return null; end if;
    if cust then insert into booking_mail (company_id, reservation_id, kind) values (new.company_id, new.id, 'confirm'); now_ := true; end if;
    if store then insert into booking_mail (company_id, reservation_id, kind) values (new.company_id, new.id, 'store_new'); now_ := true; end if;
    -- a reminder when it was booked well before: not for a booking made within the reminder time (the confirmation is enough)
    if cust and rem > 0 and new.at - make_interval(hours => rem) > now() + interval '30 minutes' then
      insert into booking_mail (company_id, reservation_id, kind, due_at) values (new.company_id, new.id, 'reminder', new.at - make_interval(hours => rem)); end if;

  elsif new.deleted and not old.deleted then
    delete from booking_mail where reservation_id = new.id and sent_at is null and kind in ('confirm', 'changed', 'reminder');

  elsif new.status = 'cancelled' and old.status = 'booked' and not new.deleted then
    delete from booking_mail where reservation_id = new.id and sent_at is null and kind in ('confirm', 'changed', 'reminder');
    if new.at > now() then
      if cust then insert into booking_mail (company_id, reservation_id, kind, meta)
        values (new.company_id, new.id, 'cancelled', jsonb_build_object('by', case when auth.uid() = new.web_user then 'customer' else 'store' end)); now_ := true; end if;
      if store and auth.uid() = new.web_user then insert into booking_mail (company_id, reservation_id, kind) values (new.company_id, new.id, 'store_cancelled'); now_ := true; end if;
    end if;

  elsif new.status = 'booked' and not new.deleted and (new.at is distinct from old.at or new.party is distinct from old.party or new.branch_id is distinct from old.branch_id) then
    if new.at > now() and cust then
      delete from booking_mail where reservation_id = new.id and sent_at is null and kind in ('changed', 'reminder');
      insert into booking_mail (company_id, reservation_id, kind, meta)
        values (new.company_id, new.id, 'changed', jsonb_build_object('oldAt', old.at, 'oldParty', old.party)); now_ := true;
      if rem > 0 and new.at - make_interval(hours => rem) > now() + interval '30 minutes' then
        insert into booking_mail (company_id, reservation_id, kind, due_at) values (new.company_id, new.id, 'reminder', new.at - make_interval(hours => rem)); end if;
    end if;
  end if;

  if now_ then perform skwyd_book_mail_wake(); end if;
  return null;
end $$;
revoke all on function public.skwyd_reservation_mail() from public, anon, authenticated;
drop trigger if exists reservations_mail on public.reservations;
create trigger reservations_mail after insert or update on public.reservations for each row execute function public.skwyd_reservation_mail();

-- what goes in an email about a reservation: the brand, the store, the time in the business's time zone, the party and the addresses
create or replace function public.skwyd_book_mail_data(p_res text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'at', r.at, 'party', r.party, 'name', r.customer_name, 'phone', r.phone, 'notes', r.notes,
    'day', to_char(r.at at time zone z.tz, 'FMDay FMDD FMMonth YYYY'), 'dayShort', to_char(r.at at time zone z.tz, 'Dy FMDD Mon'),
    'time', to_char(r.at at time zone z.tz, 'HH24:MI'), 'date', to_char(r.at at time zone z.tz, 'YYYY-MM-DD'),
    'today', (r.at at time zone z.tz)::date = (now() at time zone z.tz)::date,
    'brand', coalesce(nullif(br.name, ''), 'Your booking'), 'brandId', br.id, 'slug', br.slug,
    'store', b.name, 'storeId', b.id, 'address', concat_ws(', ', nullif(btrim(b.address), ''), nullif(btrim(b.city), '')), 'storePhone', nullif(btrim(b.phone), ''),
    'timeZone', z.tz, 'email', (select e from (select lower(btrim(coalesce(nullif(u.email, ''), wc.email))) e from auth.users u full join web_customers wc on wc.id = u.id
                                  where coalesce(u.id, wc.id) = r.web_user) x where e ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' limit 1),
    'storeEmails', skwyd_book_mail_cfg(r.company_id)->'storeEmails')
  from reservations r join branches b on b.id = r.branch_id left join brands br on br.id = b.brand_id
  cross join lateral (select skwyd_tz(r.company_id) tz) z
  where r.id = p_res;
$$;
revoke all on function public.skwyd_book_mail_data(text) from public, anon, authenticated;

-- the emails to send now: past their time, not sent, not being sent by another run (5 minutes), at most 5 tries.
-- One that no longer applies (the booking cancelled, removed or past; over a day old) is closed without sending.
create or replace function public.skwyd_book_mail_claim(p_limit int default 40)
returns table (id bigint, kind text, meta jsonb, data jsonb) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  update booking_mail m set sent_at = now(), last_error = 'skipped'
   where m.sent_at is null and m.due_at <= now() and (
     not exists (select 1 from reservations r where r.id = m.reservation_id)
     or (m.kind in ('confirm', 'changed', 'reminder') and exists (select 1 from reservations r where r.id = m.reservation_id and (r.deleted or r.status <> 'booked' or r.at < now())))
     or (m.kind = 'reminder' and m.due_at < now() - interval '6 hours')
     or (m.kind <> 'reminder' and m.created_at < now() - interval '1 day')   -- e.g. piled up before the Resend key was added: not sent a day late
     or m.tries >= 5);
  return query
  with c as (
    select m.id from booking_mail m where m.sent_at is null and m.due_at <= now() and (m.claimed_at is null or m.claimed_at < now() - interval '5 minutes')
     order by m.due_at, m.id limit greatest(1, least(p_limit, 100)) for update skip locked)
  update booking_mail m set claimed_at = now(), tries = m.tries + 1 from c where m.id = c.id
  returning m.id, m.kind, m.meta, skwyd_book_mail_data(m.reservation_id);
end $$;
revoke all on function public.skwyd_book_mail_claim(int) from public, anon, authenticated;

create or replace function public.skwyd_book_mail_done(p_id bigint, p_ok boolean, p_error text default null) returns void language sql security definer set search_path = public as $$
  update booking_mail set sent_at = case when p_ok then now() end, claimed_at = null, last_error = case when p_ok then p_error else left(coalesce(p_error, 'failed'), 300) end,
         due_at = case when p_ok then due_at else now() + make_interval(mins => 10 * tries) end
   where id = p_id;
$$;
revoke all on function public.skwyd_book_mail_done(bigint, boolean, text) from public, anon, authenticated;

grant execute on function public.skwyd_book_mail_claim(int), public.skwyd_book_mail_done(bigint, boolean, text) to service_role;

-- the portal's "Send a test": a made-up booking at the business's first store, to the saved store addresses; owners and admins only
create or replace function public.skwyd_book_mail_test() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me text := skwyd_company(); b record; tz text; t timestamptz;
begin
  if me is null or coalesce(staff_role(), '') not in ('owner', 'admin') then raise exception 'Not allowed'; end if;
  select x.id, x.name, x.address, x.city, x.phone, br.name brand, br.id brand_id, br.slug into b
    from branches x left join brands br on br.id = x.brand_id where x.company_id = me and not x.deleted order by x.active desc, x.name limit 1;
  tz := skwyd_tz(me); t := (((now() at time zone tz)::date + 1)::timestamp + interval '19 hours 30 minutes') at time zone tz;
  return jsonb_build_object('storeEmails', skwyd_book_mail_cfg(me)->'storeEmails', 'data', jsonb_build_object(
    'id', 'rs_test', 'status', 'booked', 'at', t, 'party', 4, 'name', 'Sample Customer', 'phone', '+000 00 000 000', 'notes', 'A high chair, please',
    'day', to_char(t at time zone tz, 'FMDay FMDD FMMonth YYYY'), 'dayShort', to_char(t at time zone tz, 'Dy FMDD Mon'), 'time', to_char(t at time zone tz, 'HH24:MI'),
    'date', to_char(t at time zone tz, 'YYYY-MM-DD'), 'today', false,
    'brand', coalesce(nullif(b.brand, ''), 'Your brand'), 'brandId', b.brand_id, 'slug', b.slug, 'store', coalesce(b.name, 'Your store'), 'storeId', b.id,
    'address', concat_ws(', ', nullif(btrim(b.address), ''), nullif(btrim(b.city), '')), 'storePhone', nullif(btrim(b.phone), ''), 'timeZone', tz));
end $$;
revoke all on function public.skwyd_book_mail_test() from public, anon;
grant execute on function public.skwyd_book_mail_test() to authenticated;

-- every 10 minutes: reminders that are due, and failed emails tried again (new bookings are sent at once by the trigger)
select cron.unschedule(jobid) from cron.job where jobname = 'skwyd-booking-emails';
select cron.schedule('skwyd-booking-emails', '*/10 * * * *',
  $c$select net.http_post(url := 'https://akrezmxgtorkuwxxctyk.supabase.co/functions/v1/booking-emails', body := '{"run":"outbox"}'::jsonb,
                          headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 60000)
     where exists (select 1 from public.booking_mail where sent_at is null and due_at <= now())$c$);

commit;
