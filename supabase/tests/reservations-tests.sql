-- Table reservations (2026-12-14-reservations.sql): run after seed.sql and the migration. Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
insert into reservations(id, company_id, branch_id, at, party, customer_name, phone, tables)
  values ('rs_1', 'co_eatout', 'br_hamra', '2026-12-20T19:30:00Z', 4, 'Rana', '+96170000000', array[' T1 ', 'T2', 'T1', '']);
select 'a booking starts as booked, 90 minutes: ' || case when status = 'booked' and minutes = 90 and seated_at is null then 'ok' else 'FAIL ' || status end from reservations where id = 'rs_1';
select 'its tables are trimmed, without blanks or repeats: ' || case when tables = array['T1', 'T2'] then 'ok' else 'FAIL ' || tables::text end from reservations where id = 'rs_1';
do $$ begin insert into reservations(company_id, branch_id, at, party) values ('co_eatout', 'br_b', now(), 2); raise exception 'FAIL: other store'; exception when check_violation then null; end $$;
select 'another business''s store is refused: ok';
do $$ begin insert into reservations(company_id, branch_id, at, party) values ('co_eatout', 'br_hamra', now(), 0); raise exception 'FAIL: party 0'; exception when check_violation then null; end $$;
select 'a party of 0 is refused: ok';
do $$ begin update reservations set status = 'late' where id = 'rs_1'; raise exception 'FAIL: status'; exception when check_violation then null; end $$;
select 'an unknown status is refused: ok';
update reservations set status = 'seated' where id = 'rs_1';
select 'seating records the time: ' || case when seated_at is not null then 'ok' else 'FAIL' end from reservations where id = 'rs_1';
update reservations set status = 'booked' where id = 'rs_1';
select 'back to booked clears it: ' || case when seated_at is null then 'ok' else 'FAIL' end from reservations where id = 'rs_1';
update reservations set status = 'seated', seated_at = '2026-12-20T19:41:00Z' where id = 'rs_1';
select 'the register''s own seated time is kept: ' || case when seated_at = '2026-12-20T19:41:00Z' then 'ok' else 'FAIL ' || seated_at::text end from reservations where id = 'rs_1';
insert into reservations(id, company_id, branch_id, at, party) values ('rs_b', 'co_b', 'br_b', now(), 2);

-- staff of the business read, add and change them; another business's are out of sight
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set local role authenticated;
select 'staff see their own business''s bookings only: ' || case when (select array_agg(id order by id) from reservations) = array['rs_1'] then 'ok' else 'FAIL ' || (select array_agg(id)::text from reservations) end;
insert into reservations(id, branch_id, at, party, customer_name) values ('rs_2', 'br_hamra', '2026-12-21T20:00:00Z', 2, 'Ali');
select 'staff add one (the business is filled in): ' || case when company_id = 'co_eatout' then 'ok' else 'FAIL ' || company_id end from reservations where id = 'rs_2';
update reservations set status = 'no_show' where id = 'rs_2';
select 'staff mark a no-show: ' || case when status = 'no_show' then 'ok' else 'FAIL' end from reservations where id = 'rs_2';
update reservations set party = 9 where id = 'rs_b';
reset role;
select 'another business''s booking can''t be changed: ' || case when party = 2 then 'ok' else 'FAIL' end from reservations where id = 'rs_b';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f9'); set local role authenticated;
select 'someone who isn''t staff sees none: ' || case when not exists (select 1 from reservations) then 'ok' else 'FAIL' end;
do $$ begin insert into reservations(company_id, branch_id, at, party) values ('co_eatout', 'br_hamra', now(), 2); raise exception 'FAIL: stranger'; exception when insufficient_privilege then null; end $$;
select 'and can''t add one: ok';
reset role;
rollback;
