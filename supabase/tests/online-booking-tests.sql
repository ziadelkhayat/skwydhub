-- Online table booking (2026-12-14-online-booking.sql): run after seed.sql, 2026-12-14-reservations.sql and the migration. Rolled back.
-- Every line should end in "ok". The Hamra store is open 11:00–23:30 (no weekly hours), in the business's time zone.
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', coalesce(p_uid, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '{"role":"anon"}' else json_build_object('role', 'authenticated', 'sub', p_uid)::text end, true); end $$;
-- a day well ahead, as a date in the business's time zone
create temp table d as select (now() at time zone skwyd_tz('co_eatout'))::date + 3 as day, skwyd_tz('co_eatout') as tz;
grant select on d to anon, authenticated;
create function pg_temp.at(p_hm text) returns timestamptz language sql as $$ select ((select day from d) + p_hm::time) at time zone (select tz from d) $$;

select 'booking off: the page shows no booking: ' || case when not (skwyd_web_book_info('brd_thewok')->>'online')::boolean then 'ok' else 'FAIL' end;
insert into settings (id, company_id, data) values ('reservations', 'co_eatout', '{"online":true,"slot":30,"kept":90,"maxParty":6,"maxGuests":10,"lead":60,"days":30,"note":"Tables kept 15 minutes"}')
  on conflict (id, company_id) do update set data = excluded.data;
select 'booking on: the brand''s store and rules: ' || case when (i->>'online')::boolean and i->'stores'->0->>'id' = 'br_hamra' and (i->>'maxParty')::int = 6 and i->>'note' = 'Tables kept 15 minutes' then 'ok' else 'FAIL ' || i::text end
  from (select skwyd_web_book_info('brd_thewok') i) x;
select 'the times: every 30 minutes from 11:00 to 23:00: ' || case when jsonb_array_length(s) = 25 and s->0->>'t' = '11:00' and s->-1->>'t' = '23:00' then 'ok' else 'FAIL ' || jsonb_array_length(s) || ' ' || (s->0->>'t') || '–' || (s->-1->>'t') end
  from (select skwyd_web_book_slots('brd_thewok', 'br_hamra', (select day from d), 2) s) x;
select 'a party over the largest gets no times: ' || case when skwyd_web_book_slots('brd_thewok', 'br_hamra', (select day from d), 7) = '[]'::jsonb then 'ok' else 'FAIL' end;
select 'another brand''s store gets no times: ' || case when skwyd_web_book_slots('brd_thewok', 'br_b', (select day from d), 2) = '[]'::jsonb then 'ok' else 'FAIL' end;

-- 9 guests already booked at 19:00 (capacity 10)
insert into reservations (company_id, branch_id, at, party, customer_name) values ('co_eatout', 'br_hamra', pg_temp.at('19:00'), 9, 'Walk-in group');
select '19:00 is full for 2 (and 20:30 is free): ' || case when (select x->>'ok' from jsonb_array_elements(s) x where x->>'t' = '19:00') = 'false'
  and (select x->>'ok' from jsonb_array_elements(s) x where x->>'t' = '20:30') = 'true' then 'ok' else 'FAIL' end
  from (select skwyd_web_book_slots('brd_thewok', 'br_hamra', (select day from d), 2) s) x;

-- not signed in
select pg_temp.as_user(null); set local role anon;
do $$ begin perform skwyd_web_book('brd_thewok', 'br_hamra', pg_temp.at('20:00'), 2, 'Rana', '+96170000000', null); raise exception 'FAIL: anon'; exception when insufficient_privilege then null; end $$;
select 'a visitor who isn''t signed in can''t book: ok';
select 'but sees the times: ' || case when jsonb_array_length(skwyd_web_book_slots('brd_thewok', 'br_hamra', (select day from d), 2)) = 25 then 'ok' else 'FAIL' end;
reset role;

-- a signed-in customer (not staff)
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
create function pg_temp.refused(p_at timestamptz, p_party int, p_branch text, p_msg text) returns text language plpgsql as $$
begin perform skwyd_web_book('brd_thewok', p_branch, p_at, p_party, 'Rana', '+96170000000', null); return 'FAIL: booked';
exception when check_violation then return case when sqlerrm like p_msg || '%' then 'ok' else 'FAIL: ' || sqlerrm end; end $$;
select 'a time off the 30-minute steps: ' || pg_temp.refused(pg_temp.at('20:10'), 2, 'br_hamra', 'Pick one of the times shown');
select 'a closed hour: ' || pg_temp.refused(pg_temp.at('03:00'), 2, 'br_hamra', 'The store isn''t open');
select 'the last half hour before closing: ' || pg_temp.refused(pg_temp.at('23:30'), 2, 'br_hamra', 'The store isn''t open');
select 'too soon: ' || pg_temp.refused(date_trunc('hour', now()) - interval '1 hour', 2, 'br_hamra', 'That time is too soon');
select 'too far ahead: ' || pg_temp.refused(pg_temp.at('20:00') + interval '60 days', 2, 'br_hamra', 'That day is too far ahead');
select 'too many guests: ' || pg_temp.refused(pg_temp.at('20:00'), 7, 'br_hamra', 'For more than 6 guests');
select 'a full time: ' || pg_temp.refused(pg_temp.at('19:00'), 2, 'br_hamra', 'That time is fully booked');
select 'another brand''s store: ' || pg_temp.refused(pg_temp.at('20:00'), 2, 'br_b', 'This store isn''t taking online bookings');
select 'booked: ' || case when (r->>'store') = 'Hamra' or r ? 'id' then 'ok' else 'FAIL ' || r::text end
  from (select skwyd_web_book('brd_thewok', 'br_hamra', pg_temp.at('20:30'), 2, ' Rana ', '+961 70 000 000', 'Window seat') r) x;
select 'a second booking that day: ' || pg_temp.refused(pg_temp.at('13:00'), 2, 'br_hamra', 'You already have a booking at this store that day');
select 'the customer can''t read the table itself: ' || case when not exists (select 1 from reservations) then 'ok' else 'FAIL' end;
select 'their bookings: ' || case when jsonb_array_length(b) = 1 and b->0->>'status' = 'booked' and (b->0->>'party')::int = 2 then 'ok' else 'FAIL ' || b::text end
  from (select skwyd_my_bookings('brd_thewok') b) x;
reset role;
select 'saved for the store: online, 90 minutes, the customer''s: ' || case when source = 'online' and minutes = 90 and customer_name = 'Rana' and web_user = '00000000-0000-0000-0000-0000000000b1' and created_by = 'Online' then 'ok' else 'FAIL' end
  from reservations where web_user is not null;

-- another customer can't cancel it; its owner can, once
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2'); set local role authenticated;
do $$ begin perform skwyd_web_book_cancel((select id from reservations where web_user is not null limit 1)); raise exception 'FAIL: other'; exception when check_violation then null; end $$;
select 'another customer can''t cancel it: ok';
select 'and doesn''t see it: ' || case when skwyd_my_bookings('brd_thewok') = '[]'::jsonb then 'ok' else 'FAIL' end;
reset role;
create temp table rid as select id from reservations where web_user is not null; grant select on rid to authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
select 'the customer cancels it: ' || case when skwyd_web_book_cancel((select id from rid)) then 'ok' else 'FAIL' end;
do $$ begin perform skwyd_web_book_cancel((select id from rid)); raise exception 'FAIL: twice'; exception when check_violation then null; end $$;
select 'not twice: ok';
reset role;
select 'cancelled, with a note: ' || case when status = 'cancelled' and notes like 'Window seat · Cancelled online' then 'ok' else 'FAIL ' || status || ' ' || coalesce(notes, '') end from reservations where id = (select id from rid);

-- the helpers stay closed
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
do $$ begin perform skwyd_book_cfg('co_eatout'); raise exception 'FAIL: cfg open'; exception when insufficient_privilege then null; end $$;
select 'the rules helper is server only: ok';
reset role;
update settings set data = data || '{"online":false}' where id = 'reservations' and company_id = 'co_eatout';
select 'turned off: no times: ' || case when skwyd_web_book_slots('brd_thewok', 'br_hamra', (select day from d), 2) = '[]'::jsonb then 'ok' else 'FAIL' end;
rollback;
