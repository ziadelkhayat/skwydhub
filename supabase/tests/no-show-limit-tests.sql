-- No-show protection (2026-12-16-no-show-limit.sql): run after seed.sql, the reservations and online booking migrations and this one.
-- Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', coalesce(p_uid, ''), true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
create temp table d as select (now() at time zone skwyd_tz('co_eatout'))::date + 3 as day, skwyd_tz('co_eatout') as tz;
grant select on d to authenticated;
create function pg_temp.at(p_hm text) returns timestamptz language sql as $$ select ((select day from d) + p_hm::time) at time zone (select tz from d) $$;
create function pg_temp.try(p_hm text, p_phone text) returns text language plpgsql as $$
begin perform skwyd_web_book('brd_thewok', 'br_hamra', pg_temp.at(p_hm), 2, 'Rana', p_phone, null); return 'booked';
exception when check_violation then return sqlerrm; end $$;

insert into settings (id, company_id, data) values ('reservations', 'co_eatout', '{"online":true,"slot":30,"kept":90,"maxParty":6,"lead":60,"days":30}')
  on conflict (id, company_id) do update set data = excluded.data;
select 'off by default: ' || case when (skwyd_book_cfg('co_eatout')->>'noShowLimit')::int = 0 then 'ok' else 'FAIL' end;

-- two no-shows for this phone (written differently) and one for the customer's account, earlier this year; one older than a year
insert into reservations (company_id, branch_id, at, party, customer_name, phone, status) values
  ('co_eatout', 'br_hamra', now() - interval '20 days', 2, 'Rana', '+961 70 123 456', 'no_show'),
  ('co_eatout', 'br_hamra', now() - interval '90 days', 2, 'Rana', '0070123456', 'no_show'),
  ('co_eatout', 'br_hamra', now() - interval '400 days', 2, 'Rana', '+96170123456', 'no_show');
insert into reservations (company_id, branch_id, at, party, customer_name, phone, status, web_user) values
  ('co_eatout', 'br_hamra', now() - interval '30 days', 2, 'Other name', '+96179999999', 'no_show', '00000000-0000-0000-0000-0000000000b2');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
select 'no limit set: they can book: ' || case when pg_temp.try('19:00', '+96170123456') = 'booked' then 'ok' else 'FAIL' end;
reset role;
update settings set data = data || '{"noShowLimit":3}' where id = 'reservations' and company_id = 'co_eatout';
delete from reservations where web_user = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
select 'limit 3, two no-shows this year (the older one not counted): ' || case when pg_temp.try('19:00', '+961 70 123 456') = 'booked' then 'ok' else 'FAIL' end;
reset role;
update settings set data = data || '{"noShowLimit":2}' where id = 'reservations' and company_id = 'co_eatout';
delete from reservations where web_user = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
select 'limit 2: the same phone, however written, is asked to call: ' || case when x like 'We can''t take this booking online%' then 'ok' else 'FAIL ' || x end from (select pg_temp.try('19:00', '70 123 456') x) y;
select 'another phone books: ' || case when pg_temp.try('20:00', '+96171000000') = 'booked' then 'ok' else 'FAIL' end;
reset role;
update settings set data = data || '{"noShowLimit":1}' where id = 'reservations' and company_id = 'co_eatout';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2'); set local role authenticated;
select 'limit 1: the account that missed one, with a new phone, is asked to call: ' || case when pg_temp.try('21:00', '+96176555555') like 'We can''t take this booking online%' then 'ok' else 'FAIL' end;
reset role;
rollback;
