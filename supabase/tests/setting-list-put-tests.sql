-- Settings list entries saved one by one (2026-12-14-setting-list-put.sql): run after seed.sql, 2026-12-13-role-permissions.sql and the migration.
-- Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e4','rep@eatout.test') on conflict do nothing;
insert into roles(id,name,company_id,permissions) values ('role_l_rep','Reports','co_eatout',array['bo_reports']) on conflict do nothing;
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000e4','Rami','agent') on conflict do nothing;
insert into staff_users(id,name,company_id,user_id,role_ids,role_id) values ('usr_l_rep','Rami','co_eatout','00000000-0000-0000-0000-0000000000e4','["role_l_rep"]','role_l_rep') on conflict do nothing;
insert into settings(id,company_id,data) values ('coupons','co_eatout','{"note":"keep","list":[{"id":"cpn_a","code":"A","value":5},{"id":"cpn_b","code":"B","value":10}]}')
  on conflict (company_id,id) do update set data = excluded.data;

create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
create function pg_temp.l() returns jsonb language sql as $$ select data->'list' from settings where id = 'coupons' and company_id = 'co_eatout' $$;

-- as the owner
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select skwyd_setting_list_put('coupons', '{"id":"cpn_a","deleted":true}');
reset role;
select 'one entry changed, its other fields, the other entry and the document kept: ' || case when pg_temp.l() = '[{"id":"cpn_a","code":"A","value":5,"deleted":true},{"id":"cpn_b","code":"B","value":10}]'::jsonb
  and (select data->>'note' from settings where id = 'coupons' and company_id = 'co_eatout') = 'keep' then 'ok' else 'FAIL ' || pg_temp.l()::text end;
set local role authenticated;
select skwyd_setting_list_put('coupons', '[{"id":"cpn_c","code":"C"},{"id":"cpn_d","code":"D"}]');
reset role;
select 'new entries added at the end: ' || case when jsonb_array_length(pg_temp.l()) = 4 and pg_temp.l()->3->>'id' = 'cpn_d' and pg_temp.l()->2->>'code' = 'C' then 'ok' else 'FAIL' end;
set local role authenticated;
select skwyd_setting_list_put('coupons', '{"id":"cpn_a","code":"A2"}', true);
reset role;
select 'replace swaps the entry whole: ' || case when pg_temp.l()->0 = '{"id":"cpn_a","code":"A2"}'::jsonb and jsonb_array_length(pg_temp.l()) = 4 then 'ok' else 'FAIL' end;
set local role authenticated;
select skwyd_setting_list_put('gift_cards_l_test', '{"id":"gcd_a","amount":50}');
reset role;
select 'a new document gets its list: ' || case when (select data from settings where id = 'gift_cards_l_test' and company_id = 'co_eatout') = '{"list":[{"id":"gcd_a","amount":50}]}'::jsonb then 'ok' else 'FAIL' end;
set local role authenticated;
do $$ begin perform skwyd_setting_list_put('coupons', '{"code":"X"}'); raise notice 'entry with no id: FAIL'; exception when others then raise notice 'entry with no id: refused ok (%)', sqlerrm; end $$;
do $$ begin perform skwyd_setting_list_put('coupons', '[]'); raise notice 'nothing to save: FAIL'; exception when others then raise notice 'nothing to save: refused ok (%)', sqlerrm; end $$;
reset role;

-- as Reports only
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e4');
set local role authenticated;
do $$ begin perform skwyd_setting_list_put('coupons', '{"id":"cpn_b","value":100}'); raise notice 'reports-only changes a coupon: FAIL'; exception when others then raise notice 'reports-only changes a coupon: refused ok'; end $$;
reset role;
select 'nothing changed by reports-only: ' || case when pg_temp.l()->1->>'value' = '10' then 'ok' else 'FAIL' end;
-- signed out
select 'signed out may not call it: ' || case when not has_function_privilege('anon', 'skwyd_setting_list_put(text,jsonb,boolean)', 'execute') then 'ok' else 'FAIL' end;
rollback;
