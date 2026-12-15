-- Walk-in waitlist (2026-12-15-waitlist.sql): run after seed.sql, 2026-12-14-reservations.sql (and the online booking and booking
-- email migrations, when applied) and the migration. Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;

-- the owner (staff) puts a walk-in on the list, as the register does
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set local role authenticated;
insert into reservations (id, branch_id, at, party, customer_name, phone, status, source, quoted)
  values ('rs_w1', 'br_hamra', now() - interval '20 minutes', 3, 'Walk-in Sami', '+96171000000', 'waiting', 'walkin', 15);
select 'a walk-in joins the list, with the wait they were told: ' || case when status = 'waiting' and quoted = 15 and company_id = 'co_eatout' and seated_at is null then 'ok' else 'FAIL' end
  from reservations where id = 'rs_w1';
do $$ begin update reservations set quoted = 700 where id = 'rs_w1'; raise exception 'FAIL: quoted'; exception when check_violation then null; end $$;
select 'a quote over 10 hours is refused: ok';
update reservations set called_at = now() where id = 'rs_w1';
select 'called when a table is ready: ' || case when called_at is not null and status = 'waiting' then 'ok' else 'FAIL' end from reservations where id = 'rs_w1';
update reservations set status = 'seated', tables = array['T4'] where id = 'rs_w1';
select 'seated: the time is recorded, the wait can be worked out: ' || case when seated_at is not null and seated_at - at >= interval '20 minutes' and tables = array['T4'] then 'ok' else 'FAIL' end
  from reservations where id = 'rs_w1';
update reservations set status = 'waiting' where id = 'rs_w1';
select 'back on the list clears when they sat down: ' || case when seated_at is null then 'ok' else 'FAIL' end from reservations where id = 'rs_w1';

insert into reservations (id, branch_id, at, party, customer_name, status, source) values ('rs_w2', 'br_hamra', now(), 2, 'Walk-in Lea', 'waiting', 'walkin');
update reservations set status = 'left' where id = 'rs_w2';
select 'a walk-in who left: ' || case when status = 'left' and seated_at is null then 'ok' else 'FAIL' end from reservations where id = 'rs_w2';
reset role;

-- not for another business's staff
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set local role authenticated;
select 'another business doesn''t see the list: ' || case when not exists (select 1 from reservations where source = 'walkin') then 'ok' else 'FAIL' end;
reset role;

-- online bookings don't count waiting or left walk-ins (they hold no table)
do $$ begin
  if to_regprocedure('public.skwyd_book_load(text, timestamptz, int)') is not null then
    update reservations set status = 'waiting', at = now() + interval '3 days' where id = 'rs_w1';
    if public.skwyd_book_load('br_hamra', now() + interval '3 days', 90) <> 0 then raise exception 'FAIL: waiting counted'; end if;
  end if; end $$;
select 'online booking capacity ignores the waitlist: ok';

rollback;
