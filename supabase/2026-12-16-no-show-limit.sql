-- No-show protection: the business can stop online bookings from a guest who missed too many of their bookings (Reservations →
-- Online Booking → No-shows Before Calling). The settings document "reservations" gains noShowLimit (0 = off, the default; up to 10):
-- with as many no-shows in the last 12 months, matched by the customer's ordering-page account or by the phone number's last 8 digits,
-- the ordering page says to call instead. The register and the portal show each guest's no-shows from the same rows.
-- Replaces skwyd_book_cfg and skwyd_web_book (2026-12-14-online-booking.sql), unchanged otherwise. Safe to run twice.
begin;

create or replace function public.skwyd_book_cfg(p_company text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'online', coalesce((d->>'online')::boolean, false),
    'branchIds', case when jsonb_typeof(d->'branchIds') = 'array' then d->'branchIds' else '[]'::jsonb end,
    'slot', least(120, greatest(15, coalesce(nullif(d->>'slot', '')::int, 30))),
    'kept', least(720, greatest(15, coalesce(nullif(d->>'kept', '')::int, 90))),
    'maxParty', least(500, greatest(1, coalesce(nullif(d->>'maxParty', '')::int, 8))),
    'maxGuests', greatest(0, coalesce(nullif(d->>'maxGuests', '')::int, 0)),
    'lead', least(10080, greatest(0, coalesce(nullif(d->>'lead', '')::int, 60))),
    'days', least(180, greatest(1, coalesce(nullif(d->>'days', '')::int, 30))),
    'note', left(coalesce(d->>'note', ''), 500),
    'noShowLimit', least(10, greatest(0, coalesce(nullif(d->>'noShowLimit', '')::int, 0))))
  from (select coalesce((select s.data from public.settings s where s.id = 'reservations' and s.company_id = p_company limit 1), '{}'::jsonb) d) x;
$$;
revoke all on function public.skwyd_book_cfg(text) from public, anon, authenticated;

create or replace function public.skwyd_web_book(p_brand text, p_branch text, p_at timestamptz, p_party int, p_name text, p_phone text, p_notes text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare st record; c jsonb; tz text; uid uuid := auth.uid(); rid text; lt timestamp; step int;
begin
  if uid is null then raise exception 'Sign in to book a table' using errcode = '42501'; end if;
  select * into st from public.skwyd_book_stores(p_brand) s where s.id = p_branch;
  if st.id is null or public.skwyd_sub_locked(st.company_id) then raise exception 'This store isn''t taking online bookings' using errcode = '23514'; end if;
  c := public.skwyd_book_cfg(st.company_id); tz := public.skwyd_tz(st.company_id); step := (c->>'slot')::int;
  if p_party is null or p_party < 1 then raise exception 'Choose how many guests' using errcode = '23514'; end if;
  if p_party > (c->>'maxParty')::int then raise exception 'For more than % guests, please call us', c->>'maxParty' using errcode = '23514'; end if;
  if coalesce(btrim(p_name), '') = '' or length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 8 then raise exception 'Enter your name and phone number' using errcode = '23514'; end if;
  -- a guest who has missed too many bookings at this business (in the last 12 months, by their account or their phone) books by calling
  if (c->>'noShowLimit')::int > 0 and (select count(*) from public.reservations r where r.company_id = st.company_id and r.status = 'no_show' and not r.deleted
        and r.at > now() - interval '365 days' and (r.web_user = uid or (length(regexp_replace(p_phone, '\D', '', 'g')) >= 6
          and right(regexp_replace(coalesce(r.phone, ''), '\D', '', 'g'), 8) = right(regexp_replace(p_phone, '\D', '', 'g'), 8)))) >= (c->>'noShowLimit')::int then
    raise exception 'We can''t take this booking online. Please call us to book' using errcode = '23514'; end if;
  lt := p_at at time zone tz;
  if p_at is null or (extract(hour from lt) * 60 + extract(minute from lt))::int % step <> 0 or extract(second from lt) <> 0 then raise exception 'Pick one of the times shown' using errcode = '23514'; end if;
  if p_at < now() + make_interval(mins => (c->>'lead')::int) then raise exception 'That time is too soon to book online. Please pick a later time or call us' using errcode = '23514'; end if;
  if p_at > now() + make_interval(days => (c->>'days')::int) then raise exception 'That day is too far ahead to book online' using errcode = '23514'; end if;
  if not public.skwyd_store_open(p_branch, p_at, tz) or not public.skwyd_store_open(p_branch, p_at + interval '29 minutes', tz) then
    raise exception 'The store isn''t open at that time' using errcode = '23514'; end if;
  perform pg_advisory_xact_lock(hashtext('skwyd_book:' || p_branch));
  if (select count(*) from public.reservations r where r.web_user = uid and not r.deleted and r.status = 'booked' and r.at > now()) >= 3 then
    raise exception 'You already have 3 bookings coming up. Cancel one to book another' using errcode = '23514'; end if;
  if exists (select 1 from public.reservations r where r.web_user = uid and r.branch_id = p_branch and not r.deleted and r.status = 'booked'
              and (r.at at time zone tz)::date = lt::date) then
    raise exception 'You already have a booking at this store that day' using errcode = '23514'; end if;
  if (c->>'maxGuests')::int > 0 and public.skwyd_book_load(p_branch, p_at, (c->>'kept')::int) + p_party > (c->>'maxGuests')::int then
    raise exception 'That time is fully booked. Please pick another time' using errcode = '23514'; end if;
  insert into public.reservations (company_id, branch_id, at, minutes, party, customer_name, phone, notes, status, source, created_by, web_user)
    values (st.company_id, p_branch, p_at, (c->>'kept')::int, p_party, left(btrim(p_name), 120), left(btrim(p_phone), 40), nullif(left(btrim(coalesce(p_notes, '')), 300), ''), 'booked', 'online', 'Online', uid)
    returning id into rid;
  return jsonb_build_object('id', rid, 'at', p_at, 'store', st.name);
end $$;
revoke all on function public.skwyd_web_book(text, text, timestamptz, int, text, text, text) from public, anon;
grant execute on function public.skwyd_web_book(text, text, timestamptz, int, text, text, text) to authenticated;

create index if not exists reservations_no_show on public.reservations (company_id, at) where status = 'no_show';

commit;
