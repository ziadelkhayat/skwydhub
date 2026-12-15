-- Time clock keeps 400 days of punches (2026-12-13-timeclock-keep.sql). Run after seed.sql and the migrations; every
-- line should end in "ok". Changes nothing: it all runs in one transaction that is rolled back.
begin;
update branches set lat = 33.8938, lng = 35.5018, active = true where id = 'br_hamra';
insert into staff_users(id, name, branch_ids, active, deleted, role_ids, company_id, app_uid)
  values ('su_clock', 'Clock Tester', '{}', true, false, '[]', 'co_eatout', '00000000-0000-0000-0000-0000000000c1');
-- 1,000 punches from two years ago, 2,499 from the last 7 months, one with no readable date; the tester is clocked in
insert into settings(id, company_id, data) values ('timeclock', 'co_eatout', jsonb_build_object(
  'open', jsonb_build_object('su_clock', jsonb_build_object('at', now() - interval '8 hours', 'branchId', 'br_hamra')),
  'log', (select jsonb_agg(x order by k) from (
      select k, jsonb_build_object('userId', 'su_old', 'in', to_char(now() - interval '730 days' + k * interval '1 minute', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'out', 'x') x from generate_series(1, 1000) k
      union all select 1000 + k, jsonb_build_object('userId', 'su_new', 'in', to_char(now() - interval '210 days' + k * interval '2 hours', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'out', 'x') from generate_series(1, 2499) k
      union all select 9000, '{"userId":"su_odd","in":"sometime"}'::jsonb) z)))
  on conflict (id, company_id) do update set data = excluded.data;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000c1"}', true) is not null as c \gset
set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000c1';
create temp table r as select public.skwyd_team_punch(33.8938, 35.5018, 10, null, false) res;   -- clock out now
reset role;

select 'clock-out works: ' || case when (select res->>'error' from r) is null then 'ok' else 'FAIL (' || (select res::text from r) || ')' end;
select 'all 2,499 punches from the last 7 months kept: ' || case when n = 2499 then 'ok' else 'FAIL (' || n || ')' end
  from (select count(*) n from settings, jsonb_array_elements(data->'log') l where id = 'timeclock' and company_id = 'co_eatout' and l->>'userId' = 'su_new') x;
select 'punches older than 400 days removed: ' || case when n = 0 then 'ok' else 'FAIL (' || n || ')' end
  from (select count(*) n from settings, jsonb_array_elements(data->'log') l where id = 'timeclock' and company_id = 'co_eatout' and l->>'userId' = 'su_old') x;
select 'punch with no readable date kept: ' || case when n = 1 then 'ok' else 'FAIL (' || n || ')' end
  from (select count(*) n from settings, jsonb_array_elements(data->'log') l where id = 'timeclock' and company_id = 'co_eatout' and l->>'userId' = 'su_odd') x;
select 'the new punch is last: ' || case when (data->'log'->-1->>'userId') = 'su_clock' then 'ok' else 'FAIL' end from settings where id = 'timeclock' and company_id = 'co_eatout';
select 'clocked out: ' || case when not (data->'open' ? 'su_clock') then 'ok' else 'FAIL' end from settings where id = 'timeclock' and company_id = 'co_eatout';
rollback;
