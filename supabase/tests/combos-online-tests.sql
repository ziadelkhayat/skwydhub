-- Combos on the web ordering page (2026-12-14-combos-online.sql): combo orders sent straight to the database as a signed-in customer.
-- Run after seed.sql and the migrations (online-order-rules' setup, repeated here); every line should end in "ok". Rolled back.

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

-- a meal: a bowl (its size required), and two of the drink group (a large drink +1.50, noodles, or an item not on the web menu)
insert into products(id,name,price,brand_id,company_id,sku,variants,modifiers,combo) values ('prd_meal','Meal',12,'brd_thewok','co_eatout','SKUMEAL','[]','[]',
  '{"groups":[{"id":"g1","name":"Bowl","pick":1,"items":[{"productId":"prd_m"}]},{"id":"g2","name":"Drinks","pick":2,"items":[{"productId":"prd_kid","extra":1.5},{"productId":"prd_1"},{"productId":"prd_off"}]}]}') on conflict do nothing;
update categories set product_ids = product_ids || '["prd_meal"]' where id = 'cat_web';

select pg_temp.ck('combo with its picks, re-priced (12 + Large 2 + drink extra 1.50 + noodles)', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Large)","price":0,"productId":"prd_m","options":[{"id":"opt_l","modifierId":"mod_size","name":"Large","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}', 'placed 15.50');
select pg_temp.ck('combo with a small bowl (only the drink extra)', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"}]}]}', 'placed 13.50');
select pg_temp.ck('an item of the group that isn''t on the web menu can be picked', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_off","name":"Not on the web menu","price":0,"productId":"prd_off"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}', 'placed 12.00');
select pg_temp.ck('a group not picked', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]}]}]}', 'An item in this order is missing a required choice');
select pg_temp.ck('one pick short', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"}]}]}', 'An item in this order is missing a required choice');
select pg_temp.ck('one pick too many', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}', 'An item in this order has too many choices');
select pg_temp.ck('the picked item''s required option missing', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl","price":0,"productId":"prd_m"},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}', 'An item in this order is missing a required choice');
select pg_temp.ck('an item that isn''t in the group', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]}]}]}', 'An option in this order isn''t available anymore');
select pg_temp.ck('an option that isn''t a pick', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"},{"id":"opt_l","modifierId":"mod_size","name":"Large","price":0}]}]}', 'An option in this order isn''t available anymore');
select pg_temp.ck('a pick of no group', null, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"},{"id":"cmb:g9:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}', 'An option in this order isn''t available anymore');
select pg_temp.ck('a picked item sold out at the store', $$update products set out_of_stock_branch_ids = '{br_hamra}' where id = 'prd_kid'$$, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}', 'An option in this order isn''t available anymore');
select pg_temp.ck('a picked item turned off on the web at the store', $$update products set inactive_branch_ids = '{br_hamra:online}' where id = 'prd_1'$$, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}', 'An option in this order isn''t available anymore');
select pg_temp.ck('a combo without groups', $$update products set combo = '{"groups":[]}' where id = 'prd_meal'$$, '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Small)","price":0,"productId":"prd_m","options":[{"id":"opt_s","modifierId":"mod_size","name":"Small","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}', 'An item in this order isn''t available anymore');

-- the prices the server kept on the picks: the drink's extra, the bowl's size
do $$ begin perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000c057"}', true); perform set_config('test.uid', '00000000-0000-0000-0000-00000000c057', true); end $$;
set local role authenticated;
select public.t_try_order((select o from base) || '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"Bowl (Large)","price":0,"productId":"prd_m","options":[{"id":"opt_l","modifierId":"mod_size","name":"Large","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid"},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}'::jsonb || '{"id":"ord_meal"}');
reset role;
insert into res(label, got, want) select 'picks priced by the server', (select string_agg(e->>'id' || '=' || (e->>'price')::numeric::text, ' ' order by k) from orders o, jsonb_array_elements(o.items->0->'options') with ordinality t(e, k) where o.id = 'ord_meal')
   || ' optPrice ' || (select (items->0->>'optPrice')::numeric::text from orders where id = 'ord_meal'), 'cmb:g1:prd_m:opt_l=2 cmb:g2:prd_kid=1.5 cmb:g2:prd_1=0 optPrice 3.50';
-- a pick and an option are written from the server's rows: a qty, a made-up name or any other field the page sent is dropped
do $$ begin perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000c057"}', true); perform set_config('test.uid', '00000000-0000-0000-0000-00000000c057', true); end $$;
set local role authenticated;
select public.t_try_order((select o from base) || '{"items":[{"productId":"prd_meal","name":"Meal","price":1,"qty":1,"options":[{"id":"cmb:g1:prd_m","name":"FREE FOOD","qty":500,"x":1,"price":0,"productId":"prd_m","options":[{"id":"opt_l","modifierId":"mod_size","name":"Huge","qty":"x","price":0}]},{"id":"cmb:g2:prd_kid","name":"Drink Large","price":0,"productId":"prd_kid","qty":9},{"id":"cmb:g2:prd_1","name":"Chicken Noodles","price":0,"productId":"prd_1"}]}]}'::jsonb || '{"id":"ord_meal2"}');
reset role;
insert into res(label, got, want) select 'picks rebuilt by the server', (select string_agg(e::text, ' ' order by k) from orders o, jsonb_array_elements(o.items->0->'options') with ordinality t(e, k) where o.id = 'ord_meal2'),
  '{"id": "cmb:g1:prd_m:opt_l", "name": "Bowl (Large)", "price": 2, "options": [{"id": "opt_l", "name": "Large", "price": 2, "modifierId": "mod_size"}], "productId": "prd_m", "modifierId": "cmb"} {"id": "cmb:g2:prd_kid", "name": "Drink Large", "price": 1.5, "productId": "prd_kid", "modifierId": "cmb"} {"id": "cmb:g2:prd_1", "name": "Chicken Noodles", "price": 0, "productId": "prd_1", "modifierId": "cmb"}';
insert into res(label, got, want) select 'web menu has the combo and its groups', (select p->'combo'->'groups'->1->>'pick' from jsonb_array_elements(skwyd_public_menu('brd_thewok', null)->'products') p where p->>'id' = 'prd_meal'), '2';

select label || ': ' || case when got = want then 'ok' else 'FAIL (got: ' || got || ')' end from res order by n;
rollback;
