-- Daily summary email (2026-12-14-daily-summary.sql): run after seed.sql, the roles change and the migration (its pg_net and
-- pg_cron lines need those extensions; without them, run the rest). Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
alter table orders disable trigger skwyd_order_tax;   -- fixed tax figures here (the server works them out from the items)
-- Beirut is UTC+2 in December; the business day ends at 04:00
insert into settings(id, company_id, data) values ('company', 'co_eatout', '{"name":"Eat Out","timeZone":"Asia/Beirut","dayEnd":"04:00","currencySymbol":"$"}')
  on conflict (company_id, id) do update set data = excluded.data;
create function pg_temp.o(p_id text, p_status text, p_at timestamptz, p_total numeric, p_tax numeric, p_items jsonb, p_extra jsonb default '{}') returns void language sql as $$
  insert into orders(id, company_id, channel, type, status, branch_id, brand_id, items, total, tax, discount, payment, voided_items, created_at, closed_at)
  values (p_id, 'co_eatout', 'pos', 'pickup', p_status, 'br_hamra', 'brd_thewok', p_items, p_total, p_tax, coalesce((p_extra->>'discount')::numeric, 0),
          coalesce(p_extra->'payment', '{"method":"Cash"}'), coalesce(p_extra->'voided', '[]'), p_at, case when p_status = 'closed' then p_at end) $$;
-- 10 Dec: a sale at noon (with a voided item), one at 02:30 on the 11th (still the 10th), a return, a voided order;
-- a sale at 05:00 on the 11th is the 11th; the 3rd is the same day last week
select pg_temp.o('ds_1', 'closed', '2026-12-10 10:00Z', 22, 2, '[{"name":"Burger","qty":2,"price":10.5}]', '{"discount":1,"voided":[{"name":"Tea","price":4,"qty":1}]}');
select pg_temp.o('ds_2', 'closed', '2026-12-11 00:30Z', 11, 1, '[{"name":"Fries","qty":1,"price":11,"disc":1}]', '{"payment":{"method":"Card"}}');
select pg_temp.o('ds_3', 'closed', '2026-12-11 03:00Z', 50, 5, '[{"name":"Burger","qty":5,"price":10}]');
select pg_temp.o('ds_4', 'refund', '2026-12-10 12:00Z', -5.5, -0.5, '[{"name":"Fries","qty":1,"price":5}]');
select pg_temp.o('ds_5', 'void', '2026-12-10 13:00Z', 6, 0, '[{"name":"Cola","qty":2,"price":3}]');
select pg_temp.o('ds_6', 'closed', '2026-12-03 10:00Z', 33, 3, '[{"name":"Burger","qty":3,"price":10}]');
insert into orders(id, company_id, channel, type, status, branch_id, items, total, tax, created_at, closed_at)
  values ('ds_b', 'co_b', 'pos', 'pickup', 'closed', 'br_b', '[{"name":"Other","qty":1,"price":99}]', 99, 0, '2026-12-10 10:00Z', '2026-12-10 10:00Z');

create temp table r as select skwyd_summary_data('co_eatout', '2026-12-10') v;
create temp table st as select jsonb_array_elements(v->'stores') s from r;
select 'one store, this company''s: ' || case when (select count(*) from st) = 1 and (select s->>'id' from st) = 'br_hamra' then 'ok' else 'FAIL ' || (select v::text from r) end;
select 'orders (the 02:30 sale counts on the 10th, the 05:00 one doesn''t): ' || case when (s->>'orders')::int = 2 then 'ok' else 'FAIL ' || s::text end from st;
select 'sales with tax: ' || case when (s->>'sales')::numeric = 33 then 'ok' else 'FAIL ' || s::text end from st;
select 'net sales (without tax, the return taken off): ' || case when (s->>'net')::numeric = 25 then 'ok' else 'FAIL ' || s::text end from st;
select 'same day last week: ' || case when (s->>'prev')::numeric = 30 then 'ok' else 'FAIL ' || s::text end from st;
select 'tax: ' || case when (s->>'tax')::numeric = 2.5 then 'ok' else 'FAIL ' || s::text end from st;
select 'discounts (order and item): ' || case when (s->>'discounts')::numeric = 2 then 'ok' else 'FAIL ' || s::text end from st;
select 'returns: ' || case when (s->>'returns')::numeric = 5.5 then 'ok' else 'FAIL ' || s::text end from st;
select 'voids (a voided order and a voided item): ' || case when (s->>'voids')::numeric = 10 then 'ok' else 'FAIL ' || s::text end from st;
select 'payments (return off its method): ' || case when s->'payments' = '[{"name":"Cash","amount":16.5},{"name":"Card","amount":11}]'::jsonb then 'ok' else 'FAIL ' || (s->'payments')::text end from st;
select 'top items: ' || case when s->'top' = '[{"name":"Burger","qty":2,"amount":21.0},{"name":"Fries","qty":1,"amount":10}]'::jsonb then 'ok' else 'FAIL ' || (s->'top')::text end from st;
select 'totals and currency: ' || case when (v->'total'->>'net')::numeric = 25 and v->>'currency' = '$' and (v->>'decimals')::int = 2 and v->>'company' = 'Eat Out' then 'ok' else 'FAIL ' || v::text end from r;
select 'a day without sales: ' || case when (skwyd_summary_data('co_eatout', '2026-12-20')->'total'->>'orders')::int = 0 then 'ok' else 'FAIL' end;

-- due: on, with good recipients, its hour reached (0: any time), yesterday not sent
insert into settings(id, company_id, data) values ('daily_summary', 'co_eatout', '{"on":true,"hour":0,"emails":["Owner@Example.com"," owner@example.com","not-an-email"]}')
  on conflict (company_id, id) do update set data = excluded.data;
select 'due, once per address, bad ones left out: ' || case when (select emails from skwyd_summary_due() where company_id = 'co_eatout') = array['owner@example.com'] then 'ok' else 'FAIL ' || coalesce((select emails::text from skwyd_summary_due() where company_id = 'co_eatout'), 'not due') end;
select 'for yesterday''s business day: ' || case when (select business_date from skwyd_summary_due() where company_id = 'co_eatout')
  = ((now() at time zone 'Asia/Beirut') - interval '4 hours')::date - 1 then 'ok' else 'FAIL' end;
select 'the first run claims it: ' || case when skwyd_summary_claim('co_eatout', (select business_date from skwyd_summary_due() where company_id = 'co_eatout')) then 'ok' else 'FAIL' end;
select 'then it isn''t due: ' || case when not exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout') then 'ok' else 'FAIL' end;
select 'a second claim fails: ' || case when not skwyd_summary_claim('co_eatout', ((now() at time zone 'Asia/Beirut') - interval '4 hours')::date - 1) then 'ok' else 'FAIL' end;
select skwyd_summary_release('co_eatout', ((now() at time zone 'Asia/Beirut') - interval '4 hours')::date - 1);
select 'a failed send is released and due again: ' || case when exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout') then 'ok' else 'FAIL' end;
update settings set data = data || '{"on":false}' where id = 'daily_summary' and company_id = 'co_eatout';
select 'switched off: not due: ' || case when not exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout') then 'ok' else 'FAIL' end;
update settings set data = '{"on":true,"hour":0,"emails":[]}' where id = 'daily_summary' and company_id = 'co_eatout';
select 'no recipients: not due: ' || case when not exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout') then 'ok' else 'FAIL' end;
update settings set data = '{"on":true,"hour":0,"emails":["a@b.co"]}' where id = 'daily_summary' and company_id = 'co_eatout';
update companies set active = false where id = 'co_eatout';
select 'an inactive business: not due: ' || case when not exists (select 1 from skwyd_summary_due() where company_id = 'co_eatout') then 'ok' else 'FAIL' end;
update companies set active = true where id = 'co_eatout';

-- the portal's test: owners and admins of their own business only; the server-only functions are closed to signed-in users
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set local role authenticated;
select 'the owner''s test: their recipients and figures: ' || case when (x->'emails') = '["a@b.co"]' and (x->'data'->'total'->>'net')::numeric = 25 then 'ok' else 'FAIL ' || x::text end
  from (select skwyd_summary_test('2026-12-10') x) t;
do $$ begin perform skwyd_summary_data('co_b', '2026-12-10'); raise exception 'FAIL: data open'; exception when insufficient_privilege then null; end $$;
select 'the figures function is server only: ok';
do $$ begin perform skwyd_summary_due(); raise exception 'FAIL: due open'; exception when insufficient_privilege then null; end $$;
select 'the due list is server only: ok';
reset role; select pg_temp.as_user('00000000-0000-0000-0000-0000000000cc'); set local role authenticated;
do $$ begin perform skwyd_summary_test(); raise exception 'FAIL: cashier'; exception when others then if sqlerrm <> 'Not allowed' then raise; end if; end $$;
select 'a cashier can''t: ok';
reset role;
rollback;
