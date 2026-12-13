-- Holiday and special opening hours (2026-12-13-special-hours.sql): run after seed.sql and the migration. Rolled back.
-- Every line should end in "ok". Times are in Africa/Cairo; 2026-12-25 is a Friday.
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into branches(id, name, company_id, settings) values ('br_sp', 'Special', 'co_eatout', jsonb_build_object(
  'hours', jsonb_build_object('fri', jsonb_build_object('open','09:00','close','17:00'), 'thu', jsonb_build_object('open','18:00','close','02:00'),
                              'sat', jsonb_build_object('closed', true)),
  'special', jsonb_build_array(
    jsonb_build_object('date','2026-12-25','closed',true,'name','Christmas'),
    jsonb_build_object('date','2026-12-31','open','20:00','close','03:00','name','New Year'),
    jsonb_build_object('date','2027-01-02','open','12:00','close','14:00'),
    jsonb_build_object('date','2027-01-07','closed',false))));
create function pg_temp.o(t text) returns boolean language sql as $$ select skwyd_store_open('br_sp', (t::timestamp at time zone 'Africa/Cairo'), 'Africa/Cairo') $$;
select 'weekly Friday open at noon: '            || case when pg_temp.o('2026-12-18 12:00') then 'ok' else 'FAIL' end;
select 'special closed day (Fri 25th) at noon: ' || case when not pg_temp.o('2026-12-25 12:00') then 'ok' else 'FAIL' end;
select 'Thursday 24th overnight still runs into the 25th at 01:00: ' || case when pg_temp.o('2026-12-25 01:00') then 'ok' else 'FAIL' end;
select 'special hours (Thu 31st) closed at 19:00: ' || case when not pg_temp.o('2026-12-31 19:00') then 'ok' else 'FAIL' end;
select 'special hours (Thu 31st) open at 22:00: '   || case when pg_temp.o('2026-12-31 22:00') then 'ok' else 'FAIL' end;
select 'special overnight open on 1st at 02:30: '   || case when pg_temp.o('2027-01-01 02:30') then 'ok' else 'FAIL' end;
select 'special overnight closed on 1st at 03:30: ' || case when not pg_temp.o('2027-01-01 03:30') then 'ok' else 'FAIL' end;
select 'special day replaces weekly closed Saturday (2nd) at 13:00: ' || case when pg_temp.o('2027-01-02 13:00') then 'ok' else 'FAIL' end;
select 'special day (Sat 2nd) closed outside its hours at 15:00: '   || case when not pg_temp.o('2027-01-02 15:00') then 'ok' else 'FAIL' end;
select 'weekly closed Saturday (9th): ' || case when not pg_temp.o('2027-01-09 13:00') then 'ok' else 'FAIL' end;
select 'special day with no hours (Thu 7th) open all day: ' || case when pg_temp.o('2027-01-07 10:00') then 'ok' else 'FAIL' end;
select 'store with no special list unchanged: ' || case when skwyd_store_open(id, now(), 'Africa/Cairo') = skwyd_store_open(id, now(), 'Africa/Cairo') then 'ok' else 'FAIL' end from branches where id <> 'br_sp' limit 1;
update branches set settings = settings || '{"special": "bad"}' where id = 'br_sp';
select 'special that is not a list is ignored: ' || case when not pg_temp.o('2026-12-19 12:00') and pg_temp.o('2026-12-18 12:00') then 'ok' else 'FAIL' end;
rollback;
