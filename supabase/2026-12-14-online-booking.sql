-- Online table booking: customers book a table on the brand's ordering page (order.skwydhub.com). Signed in, as for orders.
-- The rules are the business's settings document "reservations" (Reservations → Online Booking):
--   online (on/off), branchIds (none = every store of the brand), slot (minutes between times), kept (minutes a table is kept),
--   maxParty, maxGuests (guests booked at the same time at a store; 0 = no limit), lead (minutes ahead at least), days (how far ahead), note.
-- A booking is a row of reservations (source 'online', web_user = the customer) and shows in the portal and on the register at once.
begin;

alter table public.reservations add column if not exists web_user uuid;
create index if not exists reservations_web_user on public.reservations (web_user, at) where web_user is not null;

-- the rules, with their defaults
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
    'note', left(coalesce(d->>'note', ''), 500))
  from (select coalesce((select s.data from public.settings s where s.id = 'reservations' and s.company_id = p_company limit 1), '{}'::jsonb) d) x;
$$;
revoke all on function public.skwyd_book_cfg(text) from public, anon, authenticated;

-- the stores of a brand that take online bookings (active, of the brand, and in the list when there is one)
create or replace function public.skwyd_book_stores(p_brand text) returns table (id text, name text, company_id text) language sql stable security definer set search_path = public as $$
  select b.id, b.name, b.company_id from public.branches b join public.brands br on br.id = b.brand_id
   where br.id = p_brand and coalesce(br.deleted, false) = false and coalesce(b.deleted, false) = false and coalesce(b.active, true)
     and (public.skwyd_book_cfg(b.company_id)->>'online')::boolean
     and (jsonb_array_length(public.skwyd_book_cfg(b.company_id)->'branchIds') = 0 or public.skwyd_book_cfg(b.company_id)->'branchIds' ? b.id)
   order by b.name;
$$;
revoke all on function public.skwyd_book_stores(text) from public, anon, authenticated;

-- guests already booked at a store at an overlapping time (booked or seated)
create or replace function public.skwyd_book_load(p_branch text, p_at timestamptz, p_minutes int) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(r.party), 0)::int from public.reservations r
   where r.branch_id = p_branch and not r.deleted and r.status in ('booked', 'seated')
     and r.at < p_at + make_interval(mins => p_minutes) and r.at + make_interval(mins => r.minutes) > p_at;
$$;
revoke all on function public.skwyd_book_load(text, timestamptz, int) from public, anon, authenticated;

/** for the ordering page: is booking on, the stores, and the rules it shows */
create or replace function public.skwyd_web_book_info(p_brand text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text; c jsonb;
begin
  select br.company_id into cid from public.brands br where br.id = p_brand and coalesce(br.deleted, false) = false;
  if cid is null or public.skwyd_sub_locked(cid) then return jsonb_build_object('online', false); end if;
  c := public.skwyd_book_cfg(cid);
  if not (c->>'online')::boolean then return jsonb_build_object('online', false); end if;
  return jsonb_build_object('online', exists (select 1 from public.skwyd_book_stores(p_brand)),
    'stores', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name)) from public.skwyd_book_stores(p_brand) s), '[]'::jsonb),
    'maxParty', c->'maxParty', 'days', c->'days', 'lead', c->'lead', 'slot', c->'slot', 'kept', c->'kept', 'note', c->'note', 'timeZone', public.skwyd_tz(cid));
end $$;

-- the times a party can book at a store on a day (in the business's time zone): open then (and 30 minutes on), not too soon, not too far ahead, room for them
create or replace function public.skwyd_web_book_slots(p_brand text, p_branch text, p_day date, p_party int) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare st record; c jsonb; tz text; t timestamptz; out jsonb := '[]'::jsonb; step int; kept int; cap int; lead int; ahead int; m int;
begin
  select * into st from public.skwyd_book_stores(p_brand) s where s.id = p_branch;
  if st.id is null or public.skwyd_sub_locked(st.company_id) then return '[]'::jsonb; end if;
  c := public.skwyd_book_cfg(st.company_id); tz := public.skwyd_tz(st.company_id);
  step := (c->>'slot')::int; kept := (c->>'kept')::int; cap := (c->>'maxGuests')::int; lead := (c->>'lead')::int; ahead := (c->>'days')::int;
  if p_party is null or p_party < 1 or p_party > (c->>'maxParty')::int then return '[]'::jsonb; end if;
  m := 0;
  while m < 1440 loop
    t := (p_day::timestamp + make_interval(mins => m)) at time zone tz;
    if t >= now() + make_interval(mins => lead) and t <= now() + make_interval(days => ahead)
       and public.skwyd_store_open(p_branch, t, tz) and public.skwyd_store_open(p_branch, t + interval '29 minutes', tz) then
      out := out || jsonb_build_object('at', t, 't', to_char(t at time zone tz, 'HH24:MI'), 'ok', cap = 0 or public.skwyd_book_load(p_branch, t, kept) + p_party <= cap);
    end if;
    m := m + step;
  end loop;
  return out;
end $$;

-- book: a signed-in customer, at one of the times above; the same checks again, one booking at a time per store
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

-- the customer's own bookings at this brand's stores (newest first, the last 6 months and what's coming)
create or replace function public.skwyd_my_bookings(p_brand text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'at', r.at, 'party', r.party, 'status', r.status, 'branch_id', r.branch_id, 'notes', r.notes) order by r.at desc), '[]'::jsonb)
    from public.reservations r join public.branches b on b.id = r.branch_id
   where auth.uid() is not null and r.web_user = auth.uid() and b.brand_id = p_brand and not r.deleted and r.at > now() - interval '180 days';
$$;

-- the customer cancels a booking of theirs that hasn't happened yet
create or replace function public.skwyd_web_book_cancel(p_id text) returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in to manage your bookings' using errcode = '42501'; end if;
  update public.reservations set status = 'cancelled', notes = concat_ws(' · ', nullif(notes, ''), 'Cancelled online')
   where id = p_id and web_user = auth.uid() and status = 'booked' and not deleted and at > now();
  if not found then raise exception 'This booking can''t be cancelled online. Please call us' using errcode = '23514'; end if;
  return true;
end $$;

revoke all on function public.skwyd_web_book_info(text) from public;
revoke all on function public.skwyd_web_book_slots(text, text, date, int) from public;
revoke all on function public.skwyd_web_book(text, text, timestamptz, int, text, text, text) from public, anon;
revoke all on function public.skwyd_my_bookings(text) from public, anon;
revoke all on function public.skwyd_web_book_cancel(text) from public, anon;
grant execute on function public.skwyd_web_book_info(text) to anon, authenticated;
grant execute on function public.skwyd_web_book_slots(text, text, date, int) to anon, authenticated;
grant execute on function public.skwyd_web_book(text, text, timestamptz, int, text, text, text) to authenticated;
grant execute on function public.skwyd_my_bookings(text) to authenticated;
grant execute on function public.skwyd_web_book_cancel(text) to authenticated;

commit;
