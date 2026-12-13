-- Function guards (2026-12-13-function-guards.sql).
-- Run after seed.sql with the migration applied; every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on

insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000c1','guest@shop.test');
insert into customers(id,company_id,name,phone) values ('cus_g1','co_eatout','Guest','70000001');

-- an online customer: signed in, not staff
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000c1';
select set_config('request.jwt.claims', '{"role":"authenticated"}', true) is not null;
do $$ begin perform skwyd_inv_next_ref('purchase', null); raise exception 'FAIL'; exception when others then
  if sqlerrm <> 'Not allowed' then raise; end if; end $$;
select 'online customer may not take a document number: ok';
do $$ begin perform slick_inv_next_ref('purchase', null); raise exception 'FAIL'; exception when others then
  if sqlerrm <> 'Not allowed' then raise; end if; end $$;
select 'nor through the old name: ok';
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000a';
select set_config('request.jwt.claims', '{"role":"authenticated"}', true) is not null;
select 'owner takes a document number: ' || case when skwyd_inv_next_ref('purchase', null) like 'PO-%' then 'ok' else 'FAIL' end;
select 'old name gives the same kind: ' || case when slick_inv_next_ref('transfer', null) like 'TR-%' then 'ok' else 'FAIL' end;
select 'owner still sees a customer''s loyalty: ' || case when (skwyd_loyalty_info('cus_g1', null)->>'found')::boolean then 'ok' else 'FAIL' end;
commit;

select 'server may number documents: ' || case when skwyd_inv_next_ref('cost', null) like 'CA-%' then 'ok' else 'FAIL' end;
select 'signed out may not number documents: ' || case when not has_function_privilege('anon', 'skwyd_inv_next_ref(text,text)', 'execute') then 'ok' else 'FAIL' end;
select 'apps may not issue loyalty rewards directly: ' || case when not has_function_privilege('authenticated', 'skwyd_loyalty_issue(text)', 'execute')
  and not has_function_privilege('authenticated', 'slick_loyalty_issue(text)', 'execute') and not has_function_privilege('anon', 'skwyd_loyalty_issue(text)', 'execute') then 'ok' else 'FAIL' end;
select 'skwyd_hm still reads times: ' || case when skwyd_hm('09:30') = 570 and skwyd_hm('x') is null then 'ok' else 'FAIL' end;
