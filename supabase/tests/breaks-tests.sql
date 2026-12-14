-- Breaks on the time clock (2026-12-13-breaks.sql): run after seed.sql, the roles change, save-in-one-step, timeclock-add
-- and the migration. Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000b1', 'cook@eatout.test') on conflict do nothing;
insert into staff_users(id, name, company_id, app_uid) values ('usr_b_cook', 'Samir', 'co_eatout', '00000000-0000-0000-0000-0000000000b1') on conflict do nothing;
update branches set lat = 33.8938, lng = 35.5018 where id = 'br_hamra';
delete from settings where id = 'timeclock' and company_id = 'co_eatout';
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
create function pg_temp.tc() returns jsonb language sql security definer as $$ select data from settings where id = 'timeclock' and company_id = 'co_eatout' $$;
grant execute on function pg_temp.tc() to authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
set local role authenticated;
create temp table r(k text, v jsonb); grant all on r to authenticated;
create function pg_temp.r(k text) returns jsonb language sql as $$ select v from r where r.k = $1 $$;
grant execute on function pg_temp.r(text) to authenticated;
create function pg_temp.op() returns jsonb language sql as $$ select pg_temp.tc()->'open'->'usr_b_cook' $$;
grant execute on function pg_temp.op() to authenticated;
insert into r select 'b0', skwyd_team_break(true, null);
select 'not clocked in: ' || case when pg_temp.r('b0')->>'error' = 'Clock in first.' then 'ok' else 'FAIL ' || pg_temp.r('b0')::text end;
insert into r select 'in', skwyd_team_punch(33.8938, 35.5018, 10, now() - interval '5 hours', true);
select 'clocked in: ' || case when pg_temp.r('in')->>'clockedIn' = 'true' then 'ok' else 'FAIL ' || pg_temp.r('in')::text end;
insert into r select 'b1', skwyd_team_break(true, now() - interval '3 hours');
select 'break started (sent later from an offline phone): ' || case when pg_temp.r('b1')->>'onBreak' = 'true' and (pg_temp.op()->'breaks'->0->>'start')::timestamptz = now() - interval '3 hours' then 'ok' else 'FAIL ' || coalesce(pg_temp.op()::text, 'null') end;
insert into r select 'b2', skwyd_team_break(true, now() - interval '170 minutes');
select 'started twice: nothing new: ' || case when pg_temp.r('b2')->>'same' = 'true' and jsonb_array_length(pg_temp.op()->'breaks') = 1 then 'ok' else 'FAIL ' || coalesce(pg_temp.op()::text, 'null') end;
insert into r select 'b3', skwyd_team_break(false, now() - interval '150 minutes');
select 'break ended: ' || case when pg_temp.r('b3')->>'onBreak' = 'false' and (pg_temp.op()->'breaks'->0->>'end')::timestamptz = now() - interval '150 minutes' then 'ok' else 'FAIL ' || coalesce(pg_temp.op()::text, 'null') end;
insert into r select 'b4', skwyd_team_break(false, null);
select 'ended twice: nothing new: ' || case when pg_temp.r('b4')->>'same' = 'true' then 'ok' else 'FAIL ' || pg_temp.r('b4')::text end;
insert into r select 'b5', skwyd_team_break(true, now() - interval '30 minutes');
select 'a second break, left open: ' || case when pg_temp.r('b5')->>'onBreak' = 'true' and jsonb_array_length(pg_temp.op()->'breaks') = 2 then 'ok' else 'FAIL ' || coalesce(pg_temp.op()::text, 'null') end;
insert into r select 'out', skwyd_team_punch(33.8938, 35.5018, 10, now() - interval '10 minutes', false);
select 'clocked out: ' || case when pg_temp.r('out')->>'clockedIn' = 'false' then 'ok' else 'FAIL ' || pg_temp.r('out')::text end;
select 'the punch keeps both breaks; the open one ends at clock-out: ' || case when jsonb_array_length(x->'breaks') = 2 and (x->'breaks'->1->>'end')::timestamptz = (x->>'out')::timestamptz
    and extract(epoch from (x->'breaks'->0->>'end')::timestamptz - (x->'breaks'->0->>'start')::timestamptz) = 1800 then 'ok' else 'FAIL ' || x::text end
  from jsonb_array_elements(pg_temp.tc()->'log') x where x->>'userId' = 'usr_b_cook';
insert into r select 'b6', skwyd_team_break(true, null);
select 'no break after clocking out: ' || case when pg_temp.r('b6')->>'error' = 'Clock in first.' then 'ok' else 'FAIL ' || pg_temp.r('b6')::text end;
insert into r select 'in2', skwyd_team_punch(33.8938, 35.5018, 10, now() - interval '5 minutes', true);
insert into r select 'b7', skwyd_team_break(true, now() - interval '20 minutes');
select 'a break sent from before the clock-in starts at the clock-in: ' || case when (pg_temp.op()->'breaks'->0->>'start')::timestamptz = (pg_temp.op()->>'at')::timestamptz then 'ok' else 'FAIL ' || coalesce(pg_temp.op()::text, 'null') end;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');   -- the owner clocks them out in the portal
set local role authenticated;
select skwyd_tc_edit('clockout', 'usr_b_cook', (pg_temp.tc()->'open'->'usr_b_cook'->>'at'), null, null, 'Owner');
select 'clocked out by a manager: the open break ends then too: ' || case when x->'breaks'->0->>'end' is not null and (x->'breaks'->0->>'end')::timestamptz = (x->>'out')::timestamptz then 'ok' else 'FAIL ' || x::text end
  from jsonb_array_elements(pg_temp.tc()->'log') x where x->>'userId' = 'usr_b_cook' and jsonb_array_length(x->'breaks') = 1;
reset role;
select 'the helper is not callable by the apps: ' || case when not has_function_privilege('authenticated', 'skwyd_tc_breaks(jsonb,timestamptz)', 'execute') and not has_function_privilege('anon', 'skwyd_team_break(boolean,timestamptz)', 'execute') then 'ok' else 'FAIL' end;
rollback;
