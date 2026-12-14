-- Coupons on the POS (2026-12-13-coupon-limits.sql): run after seed.sql, the roles change and the migration. Rolled back.
-- Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000cc','cashier@eatout.test') on conflict do nothing;
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000cc','Cara','cashier') on conflict do nothing;
insert into settings(id, company_id, data) values ('discounts', 'co_eatout', '{"list":[{"id":"dsc_10","name":"Ten off","type":"pct","amount":10,"qualification":"order"},{"id":"dsc_gone","name":"Gone","type":"pct","amount":5,"deleted":true}]}')
  on conflict (company_id, id) do update set data = excluded.data;
insert into settings(id, company_id, data) values ('coupons', 'co_eatout', jsonb_build_object('list', jsonb_build_array(
  jsonb_build_object('id','cpn_a','code','WELCOME','name','Welcome','type','order','discountId','dsc_10','maxUses',3,'maxPerCustomer',1,'start','2026-01-01','end','2099-12-31'),
  jsonb_build_object('id','cpn_b','code','OLD','discountId','dsc_10','maxUses',5,'start','2020-01-01','end','2020-12-31'),
  jsonb_build_object('id','cpn_c','code','LATER','discountId','dsc_10','maxUses',5,'start','2099-01-01','end','2099-12-31'),
  jsonb_build_object('id','cpn_d','code','OFF','discountId','dsc_10','maxUses',5,'active',false),
  jsonb_build_object('id','cpn_e','code','NODISC','discountId','dsc_gone','maxUses',5),
  jsonb_build_object('id','cpn_f','code','TWICE','discountId','dsc_10','maxUses',1),
  jsonb_build_object('id','cpn_x','code','DELETED','discountId','dsc_10','deleted',true))))
  on conflict (company_id, id) do update set data = excluded.data;
create function pg_temp.as_user(p_uid text) returns void language plpgsql as $$ begin
  perform set_config('test.uid', p_uid, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true); end $$;
create function pg_temp.ord(p_id text, p_phone text, p_disc jsonb, p_items jsonb default '[{"productId":"prd_1","price":10,"qty":1}]') returns void language sql as $$
  insert into orders(id, company_id, channel, type, status, branch_id, brand_id, phone, items, discounts, total) values (p_id, 'co_eatout', 'pos', 'pickup', 'closed', 'br_hamra', 'brd_thewok', p_phone, p_items, p_disc, 9) $$;
create function pg_temp.uses(c text) returns int language sql as $$ select count(*)::int from coupon_uses where coupon_id = c $$;
grant execute on function pg_temp.ord(text, text, jsonb, jsonb), pg_temp.uses(text) to authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000cc');   -- a cashier
set local role authenticated;
select 'found, with its discount: ' || case when r->>'ok' = 'true' and r->'discount'->>'id' = 'dsc_10' and r->'coupon'->>'code' = 'WELCOME' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check(' welcome ', '03111111') r;
select 'unknown code: ' || case when r->>'msg' = 'Coupon not found' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('NOPE', null) r;
select 'deleted coupon: ' || case when r->>'msg' = 'Coupon not found' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('DELETED', null) r;
select 'expired: ' || case when r->>'msg' = 'This coupon has expired' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('OLD', null) r;
select 'not started: ' || case when r->>'msg' like 'This coupon can''t be used yet' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('LATER', null) r;
select 'not active: ' || case when r->>'msg' = 'This coupon is not active' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('OFF', null) r;
select 'its discount deleted: ' || case when r->>'msg' like '%discount was deleted' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('NODISC', null) r;
select 'limit per customer needs a customer: ' || case when r->>'msg' like 'Add the customer first%' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('WELCOME', null) r;
select pg_temp.ord('o1', '03111111', '[{"type":"amt","value":0,"setId":"dsc_10","coupon":{"id":"cpn_a","code":"WELCOME"}}]');
select 'an order with the coupon is one use, with its customer: ' || case when pg_temp.uses('cpn_a') = 1 and (select customer_id from coupon_uses where order_id = 'o1') is not null then 'ok' else 'FAIL' end;
select 'same customer refused: ' || case when r->>'msg' = 'This customer has already used this coupon' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('WELCOME', ' 03111111') r;
select 'another customer allowed: ' || case when r->>'ok' = 'true' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('WELCOME', '03222222') r;
update orders set notes = 'x', items = items where id = 'o1';
select 'saving the order again is still one use: ' || case when pg_temp.uses('cpn_a') = 1 then 'ok' else 'FAIL' end;
update orders set discounts = '[]' where id = 'o1';
select 'coupon taken off the order: use given back: ' || case when pg_temp.uses('cpn_a') = 0 then 'ok' else 'FAIL' end;
update orders set discounts = '[{"type":"amt","value":0,"setId":"dsc_10","coupon":{"id":"cpn_a","code":"WELCOME"}}]' where id = 'o1';
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set local role authenticated;   -- voiding needs an owner or admin
update orders set status = 'void' where id = 'o1';
reset role; select pg_temp.as_user('00000000-0000-0000-0000-0000000000cc'); set local role authenticated;
select 'void order gives it back: ' || case when pg_temp.uses('cpn_a') = 0 then 'ok' else 'FAIL' end;
select pg_temp.ord('o2', null, '[]', '[{"productId":"prd_1","price":10,"qty":1,"discs":[{"name":"Ten off","setId":"dsc_10","pct":10,"coupon":{"id":"cpn_f","code":"TWICE"}}]}]');
select 'a coupon on an item counts: ' || case when pg_temp.uses('cpn_f') = 1 then 'ok' else 'FAIL' end;
select 'maximum uses reached: ' || case when r->>'msg' = 'This coupon has reached its maximum uses' then 'ok' else 'FAIL ' || r::text end from skwyd_coupon_check('TWICE', null) r;
select 'an order over the limit (sent from an offline tablet) is still saved: ' || case when (select pg_temp.ord('o3', null, '[{"type":"amt","value":0,"setId":"dsc_10","coupon":{"id":"cpn_f"}}]')) is null and pg_temp.uses('cpn_f') = 2 then 'ok' else 'FAIL' end;
insert into orders(id, company_id, channel, type, status, branch_id, brand_id, items, discounts, total, payment) values
  ('s1', 'co_eatout', 'pos', 'pickup', 'closed', 'br_hamra', 'brd_thewok', '[{"productId":"prd_1","price":10,"qty":0.5}]', '[{"type":"amt","value":0,"setId":"dsc_10","coupon":{"id":"cpn_b"}}]', 4.5, '{"split":{"part":1,"of":2,"group":"spl_1"}}'),
  ('s2', 'co_eatout', 'pos', 'pickup', 'closed', 'br_hamra', 'brd_thewok', '[{"productId":"prd_1","price":10,"qty":0.5}]', '[{"type":"amt","value":0,"setId":"dsc_10","coupon":{"id":"cpn_b"}}]', 4.5, '{"split":{"part":2,"of":2,"group":"spl_1"}}');
select 'a split check (two orders, one sale) is one use: ' || case when pg_temp.uses('cpn_b') = 1 then 'ok' else 'FAIL ' || pg_temp.uses('cpn_b') end;
reset role;
select 'visitors can''t check coupons: ' || case when not has_function_privilege('anon', 'skwyd_coupon_check(text,text)', 'execute') then 'ok' else 'FAIL' end;
rollback;
