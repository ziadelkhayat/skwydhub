-- Online order rules (2026-12-13-online-order-rules.sql): each rule is tried by a visitor sending an order straight to
-- the database. Run after seed.sql and the migrations; every line should end in "ok". Changes nothing: it all runs in one
-- transaction that is rolled back.

begin;
-- ===== a Web Ordering setup for The Wok (Hamra), open all day
insert into brands(id,name,company_id) values ('brd_other','Other Brand','co_eatout') on conflict do nothing;
insert into branches(id,name,brand_id,code,company_id) values ('br_other','Other','brd_other','OTH','co_eatout'), ('br_verdun','Verdun','brd_thewok','VER','co_eatout') on conflict do nothing;
update branches set open_time = '00:00', close_time = '00:00', active = true, settings = '{}' where id = 'br_hamra';
insert into settings(id,company_id,data) values
  ('online_brd_thewok','co_eatout','{"enabled":true,"modes":{"delivery":true,"takeaway":true,"dinein":true},"branches":{"br_hamra":{}},"checkout":{"schedule":true,"scheduleDays":3}}'),
  ('sales_channels','co_eatout','{"list":[{"id":"ch_web","kind":"online","brandId":"brd_thewok"}]}')
  on conflict (id, company_id) do update set data = excluded.data;
insert into categories(id,name,brand_id,company_id,channel,product_ids) values ('cat_web','Web Menu','brd_thewok','co_eatout','online','["prd_1","prd_par","prd_m"]')
  on conflict (id) do update set channel = 'online', product_ids = excluded.product_ids, deleted = false, inactive_branch_ids = '{}';
insert into products(id,name,price,brand_id,company_id,sku,variants,modifiers) values
  ('prd_off','Not on the web menu',5,'brd_thewok','co_eatout','SKUOFF','[]','[]'),
  ('prd_par','Drink',0,'brd_thewok','co_eatout','SKUPAR','[{"productId":"prd_kid","name":"Large"}]','[]'),
  ('prd_kid','Drink Large',4,'brd_thewok','co_eatout','SKUKID','[]','[]'),
  ('prd_m','Bowl',8,'brd_thewok','co_eatout','SKUM','[]','[{"modifierId":"mod_size","min":1,"max":1}]') on conflict do nothing;
insert into modifiers(id,name,company_id) values ('mod_size','Size','co_eatout') on conflict do nothing;
insert into modifier_options(id,modifier_id,name,price,company_id) values ('opt_s','mod_size','Small',0,'co_eatout'), ('opt_l','mod_size','Large',2,'co_eatout') on conflict do nothing;
insert into delivery_zones(id,name,branch_id,fee,min_order,active,company_id) values
  ('z_1','Hamra','br_hamra',2,15,true,'co_eatout'), ('z_ver','Verdun','br_verdun',1,0,true,'co_eatout') on conflict do nothing;

-- places an order as whoever is running, and says what happened
create or replace function public.t_try_order(p jsonb) returns text language plpgsql as $$
declare cols text := (select string_agg(quote_ident(k), ',') from jsonb_object_keys(p) k);
begin
  execute format('insert into orders(%s) select %s from jsonb_populate_record(null::orders, $1)', cols, cols) using p;
  return 'placed';
exception when others then return sqlerrm;
end $$;
grant execute on function public.t_try_order(jsonb) to anon, authenticated;
create temp table base as select '{"id":"ord_t","brand_id":"brd_thewok","channel":"online","status":"pending","source":"API","type":"pickup","branch_id":"br_hamra",
  "customer_name":"Test","phone":"03111111","customer_user_id":"00000000-0000-0000-0000-00000000c057","items":[{"productId":"prd_1","name":"Chicken Noodles","price":1,"qty":2}],"subtotal":1,"total":1}'::jsonb o;
grant select on base to anon, authenticated;
create temp table res(n serial, label text, got text, want text);
grant all on res, res_n_seq to anon, authenticated;

-- one case: optional setup as the owner of the database, then the order as a visitor
create or replace function pg_temp.ck(label text, setup text, extra jsonb, want text, visitor boolean default false) returns void language plpgsql as $$
declare got text;
begin
  begin
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);   -- the setup runs as a server integration
    if setup is not null then execute setup; end if;
    if visitor then   -- not signed in
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
      set local role anon;
      got := public.t_try_order(((select o from base) - 'customer_user_id') || extra);
    else              -- a signed-in online customer (not staff), as the ordering page sends it
      perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000c057"}', true);
      perform set_config('test.uid', '00000000-0000-0000-0000-00000000c057', true);
      set local role authenticated;
      got := public.t_try_order((select o from base) || extra);
    end if;
    reset role;
    if got = 'placed' then got := got || ' ' || (select total from orders where id = 'ord_t'); end if;   -- the total the database worked out
    raise exception using errcode = 'P0001', message = 'undo';   -- undo the setup and the order (variables keep their value)
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'undo' then raise; end if;
  end;
  insert into res(label, got, want) values (label, got, want);
end $$;

select pg_temp.ck('pickup order goes through, re-priced', null, '{}', 'placed 20.00');
select pg_temp.ck('Web Ordering turned off', $$update settings set data = data || '{"enabled":false}' where id = 'online_brd_thewok'$$, '{}', 'Online ordering is turned off for this business');
select pg_temp.ck('no Web Ordering sales channel', $$update settings set data = '{"list":[{"id":"ch_web","kind":"online","brandId":"brd_thewok","deleted":true}]}' where id = 'sales_channels' and company_id = 'co_eatout'$$, '{}', 'Online ordering is turned off for this business');
select pg_temp.ck('store of another brand', null, '{"branch_id":"br_other"}', 'This store isn''t taking online orders');
select pg_temp.ck('inactive store', $$update branches set active = false where id = 'br_hamra'$$, '{}', 'This store isn''t taking online orders');
select pg_temp.ck('store paused in Web Ordering', $$update settings set data = jsonb_set(data, '{branches,br_hamra}', '{"paused":true}') where id = 'online_brd_thewok'$$, '{}', 'This store isn''t taking online orders right now');
select pg_temp.ck('store turned off for the web', $$update branches set settings = '{"webOff":true}' where id = 'br_hamra'$$, '{}', 'This store isn''t taking online orders right now');
select pg_temp.ck('pickup turned off', $$update settings set data = jsonb_set(data, '{modes,takeaway}', 'false') where id = 'online_brd_thewok'$$, '{}', 'This store doesn''t take this kind of order online');
select pg_temp.ck('delivery turned off at this store', $$update settings set data = jsonb_set(data, '{branches,br_hamra}', '{"delivery":false}') where id = 'online_brd_thewok'$$, '{"type":"delivery","zone_id":"z_1"}', 'This store doesn''t take this kind of order online');
select pg_temp.ck('delivery paused at the store', $$update branches set settings = '{"pauseDelivery":true}' where id = 'br_hamra'$$, '{"type":"delivery","zone_id":"z_1"}', 'This store isn''t delivering right now');
select pg_temp.ck('store closed today', $$update branches set settings = jsonb_build_object('hours', (select jsonb_object_agg(d, '{"closed":true}'::jsonb) from unnest(array['sun','mon','tue','wed','thu','fri','sat']) d)) where id = 'br_hamra'$$, '{}', 'This store is closed now');
select pg_temp.ck('scheduled for tomorrow goes through', null, jsonb_build_object('scheduled_at', now() + interval '1 day'), 'placed 20.00');
select pg_temp.ck('scheduled orders turned off', $$update settings set data = jsonb_set(data, '{checkout,schedule}', 'false') where id = 'online_brd_thewok'$$, jsonb_build_object('scheduled_at', now() + interval '1 day'), 'This store doesn''t take scheduled orders');
select pg_temp.ck('scheduled too far ahead', null, jsonb_build_object('scheduled_at', now() + interval '10 days'), 'The store isn''t open at the time you picked');
select pg_temp.ck('scheduled in the past', null, jsonb_build_object('scheduled_at', now() - interval '1 hour'), 'The store isn''t open at the time you picked');
select pg_temp.ck('inactive item', $$update products set active = false where id = 'prd_1'$$, '{}', 'An item in this order isn''t available anymore');
select pg_temp.ck('item turned off on the web menu at this store', $$update products set inactive_branch_ids = '{br_hamra:online}' where id = 'prd_1'$$, '{}', 'An item in this order isn''t available anymore');
select pg_temp.ck('item turned off for pickup only', $$update products set inactive_branch_ids = '{br_hamra:online:pickup}' where id = 'prd_1'$$, '{}', 'An item in this order isn''t available anymore');
select pg_temp.ck('item sold out at this store', $$update products set out_of_stock_branch_ids = '{br_hamra}' where id = 'prd_1'$$, '{}', 'An item in this order isn''t available anymore');
select pg_temp.ck('item not on the web menu', null, '{"items":[{"productId":"prd_off","qty":1}]}', 'An item in this order isn''t available anymore');
select pg_temp.ck('web categories hidden at this store', $$update categories set inactive_branch_ids = '{br_hamra:online}' where channel = 'online' and company_id = 'co_eatout'$$, '{}', 'An item in this order isn''t available anymore');
select pg_temp.ck('variant of a web menu item goes through', null, '{"items":[{"productId":"prd_kid","qty":1}]}', 'placed 4.00');
select pg_temp.ck('item with its required choice goes through', null, '{"items":[{"productId":"prd_m","qty":1,"options":[{"id":"opt_l","modifierId":"mod_size"}]}]}', 'placed 10.00');
select pg_temp.ck('required choice missing', null, '{"items":[{"productId":"prd_m","qty":1}]}', 'An item in this order is missing a required choice');
select pg_temp.ck('required choice with nothing left to pick is skipped', $$update modifier_options set out_of_stock_branch_ids = '{br_hamra}' where modifier_id = 'mod_size'$$, '{"items":[{"productId":"prd_m","qty":1}]}', 'placed 8.00');
select pg_temp.ck('too many choices', null, '{"items":[{"productId":"prd_m","qty":1,"options":[{"id":"opt_l"},{"id":"opt_s"}]}]}', 'An item in this order has too many choices');
select pg_temp.ck('choice sold out', $$update modifier_options set out_of_stock_branch_ids = '{br_hamra}' where id = 'opt_l'$$, '{"items":[{"productId":"prd_m","qty":1,"options":[{"id":"opt_l"}]}]}', 'An option in this order isn''t available anymore');
select pg_temp.ck('choice turned off on the web', $$update modifier_options set inactive_branch_ids = '{br_hamra:online}' where id = 'opt_l'$$, '{"items":[{"productId":"prd_m","qty":1,"options":[{"id":"opt_l"}]}]}', 'An option in this order isn''t available anymore');
select pg_temp.ck('delivery goes through with the zone fee', null, '{"type":"delivery","zone_id":"z_1"}', 'placed 22.00');
select pg_temp.ck('delivery below the zone minimum', null, '{"type":"delivery","zone_id":"z_1","items":[{"productId":"prd_1","qty":1}]}', 'This order is below the minimum order');
select pg_temp.ck('zone of another store', null, '{"type":"delivery","zone_id":"z_ver"}', 'Choose where to deliver the order');
select pg_temp.ck('inactive zone', $$update delivery_zones set active = false where id = 'z_1'$$, '{"type":"delivery","zone_id":"z_1"}', 'Choose where to deliver the order');
select pg_temp.ck('a visitor who isn''t signed in can''t order', null, '{}', 'Sign in to place your order', true);
select pg_temp.ck('a 4th order by the same customer within 10 minutes', $$insert into orders(id,channel,type,status,branch_id,brand_id,company_id,items,total,customer_user_id)
  select 'ord_prev' || k, 'online', 'pickup', 'pending', 'br_hamra', 'brd_thewok', 'co_eatout', '[]', 1, '00000000-0000-0000-0000-00000000c057' from generate_series(1, 3) k$$, '{}', 'You''ve just placed several orders. Please wait a few minutes, or call the store');
select pg_temp.ck('2 earlier orders still allow a 3rd', $$insert into orders(id,channel,type,status,branch_id,brand_id,company_id,items,total,customer_user_id)
  select 'ord_prev' || k, 'online', 'pickup', 'pending', 'br_hamra', 'brd_thewok', 'co_eatout', '[]', 1, '00000000-0000-0000-0000-00000000c057' from generate_series(1, 2) k$$, '{}', 'placed 20.00');
select pg_temp.ck('pickup below the store minimum', $$update settings set data = jsonb_set(data, '{branches,br_hamra}', '{"minPickup":50}') where id = 'online_brd_thewok'$$, '{}', 'This order is below the minimum order');
select label || ': ' || case when got = want then 'ok' else 'FAIL (got: ' || got || ')' end from res order by n;

-- a server integration (not a visitor) is not held to these rules
savepoint s1;
update settings set data = data || '{"enabled":false}' where id = 'online_brd_thewok';
select set_config('request.jwt.claims', '{"role":"service_role"}', true) is not null as claims_set \gset
select 'server integration not held to the rules: ' || case when public.t_try_order((select o from base)) like 'placed%' then 'ok' else 'FAIL' end;
rollback to savepoint s1;

-- opening hours, in the business's time zone: 12:00 PM – 1:50 AM every day, closed Mondays (14-12-2026 is a Monday)
update branches set settings = jsonb_build_object('hours', (select jsonb_object_agg(d, case when d = 'mon' then '{"closed":true}'::jsonb else '{"open":"12:00","close":"01:50"}'::jsonb end)
  from unnest(array['sun','mon','tue','wed','thu','fri','sat']) d)) where id = 'br_hamra';
select x.l || ': ' || case when public.skwyd_store_open('br_hamra', x.t::timestamptz, 'Asia/Beirut') = x.w then 'ok' else 'FAIL' end
from (values ('Saturday 1:00 PM open', '2026-12-12 13:00+02', true), ('Saturday 11:00 AM closed', '2026-12-12 11:00+02', false),
             ('Sunday 12:30 AM open (Saturday''s late hours)', '2026-12-13 00:30+02', true), ('Sunday 2:00 AM closed', '2026-12-13 02:00+02', false),
             ('Monday 12:30 AM open (Sunday''s late hours)', '2026-12-14 00:30+02', true), ('Monday 1:00 PM closed (closed Mondays)', '2026-12-14 13:00+02', false),
             ('Tuesday 12:30 AM closed (Monday closed)', '2026-12-15 00:30+02', false),
             ('Saturday 1:00 PM in UTC is 3:00 PM in Beirut: open', '2026-12-12 13:00+00', true)) x(l, t, w);
rollback;
