-- Daily summary claims that run out and the "Send a test" limit (2026-12-15-summary-claim-expiry-test-limit.sql).
-- Run after seed.sql and the migrations (run-local.sh does). Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into settings(id, company_id, data) values ('company', 'co_eatout', '{"name":"Eat Out","timeZone":"Asia/Beirut","dayEnd":"04:00"}')
  on conflict (company_id, id) do update set data = excluded.data;
insert into settings(id, company_id, data) values ('daily_summary', 'co_eatout', '{"on":true,"hour":0,"emails":["owner@example.com"]}')
  on conflict (company_id, id) do update set data = excluded.data;
select ((now() at time zone 'Asia/Beirut') - interval '4 hours')::date - 1 as day \gset

select 'due before any run: ' || case when exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout') then 'ok' else 'FAIL' end;
select 'the first run claims it: ' || case when skwyd_summary_claim('co_eatout', :'day') then 'ok' else 'FAIL' end;
select 'claimed: not due, a second claim fails: ' || case when not exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout')
  and not skwyd_summary_claim('co_eatout', :'day') then 'ok' else 'FAIL' end;
-- the run stopped before it sent or released the day: 11 minutes later
update daily_summary_sends set claimed_at = now() - interval '11 minutes' where company_id = 'co_eatout' and business_date = :'day';
select 'a claim older than 10 minutes and not sent is due again: ' || case when exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout') then 'ok' else 'FAIL' end;
select 'and the next run takes it over: ' || case when skwyd_summary_claim('co_eatout', :'day') then 'ok' else 'FAIL' end;
select 'only once: ' || case when not skwyd_summary_claim('co_eatout', :'day') then 'ok' else 'FAIL' end;
select skwyd_summary_done('co_eatout', :'day');
update daily_summary_sends set claimed_at = now() - interval '3 days' where company_id = 'co_eatout' and business_date = :'day';
select 'a sent day is never due or claimed again: ' || case when not exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout')
  and not skwyd_summary_claim('co_eatout', :'day') then 'ok' else 'FAIL' end;
select 'marked sent: ' || case when (select done and sent_at > now() - interval '1 minute' from daily_summary_sends where company_id = 'co_eatout' and business_date = :'day') then 'ok' else 'FAIL' end;
select skwyd_summary_release('co_eatout', :'day');
select 'a failed send is released and due again: ' || case when exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout') then 'ok' else 'FAIL' end;
insert into daily_summary_sends (company_id, business_date) values ('co_eatout', :'day');
select 'a row from before (no claim time) counts as sent: ' || case when not exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout')
  and not skwyd_summary_claim('co_eatout', :'day') then 'ok' else 'FAIL' end;
select 'skwyd_summary_done is server only: ' || case when not has_function_privilege('authenticated', 'skwyd_summary_done(text,date)', 'execute')
  and not has_function_privilege('anon', 'skwyd_summary_done(text,date)', 'execute') and has_function_privilege('service_role', 'skwyd_summary_done(text,date)', 'execute') then 'ok' else 'FAIL' end;
select 'the test log is server only: ' || case when not has_table_privilege('authenticated', 'mail_tests', 'select')
  and not has_function_privilege('authenticated', 'skwyd_mail_test_take(text,text)', 'execute') then 'ok' else 'FAIL' end;

-- "Send a test": 5 an hour per business and kind
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
create function pg_temp.tries(p_fn text, p_n int) returns text language plpgsql as $$
declare i int; ok int := 0; msg text := '';
begin
  for i in 1..p_n loop
    begin execute 'select ' || p_fn || '()'; ok := ok + 1;
    exception when others then msg := sqlerrm; end;
  end loop;
  return ok || ' sent, then: ' || msg;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set local role authenticated;
select 'summary tests: 5, then refused: ' || case when x like '5 sent, then: Too many tests%' then 'ok' else 'FAIL ' || x end from (select pg_temp.tries('skwyd_summary_test', 6) x) t;
select 'booking tests count apart: ' || case when x like '5 sent, then: Too many tests%' then 'ok' else 'FAIL ' || x end from (select pg_temp.tries('skwyd_book_mail_test', 7) x) t;
reset role;
update mail_tests set at = now() - interval '61 minutes' where company_id = 'co_eatout';
set local role authenticated;
select 'an hour later it works again: ' || case when x = '1 sent, then: ' then 'ok' else 'FAIL ' || x end from (select pg_temp.tries('skwyd_summary_test', 1) x) t;
reset role;
rollback;
