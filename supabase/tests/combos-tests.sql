-- Combos (2026-12-14-combos.sql): run after seed.sql, the roles change and the migration. Rolled back.
-- Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into inventory_items(id,name,company_id,cost,factor) values ('inv_c_bun','Bun','co_eatout',1,1), ('inv_c_patty','Patty','co_eatout',3,1),
  ('inv_c_potato','Potato','co_eatout',2,1000), ('inv_c_cola','Cola can','co_eatout',1,1), ('inv_c_cheese','Cheese slice','co_eatout',1,1), ('inv_c_onion','Onion','co_eatout',1,1) on conflict do nothing;
insert into products(id,name,company_id,price,ingredients) values
  ('prd_c_burger','Burger','co_eatout',8,'[{"itemId":"inv_c_bun","qty":1},{"itemId":"inv_c_patty","qty":1},{"itemId":"inv_c_onion","qty":1}]'),
  ('prd_c_fries','Fries','co_eatout',3,'[{"itemId":"inv_c_potato","qty":200}]'),
  ('prd_c_cola','Cola','co_eatout',2,'[{"itemId":"inv_c_cola","qty":1}]'),
  ('prd_c_fixed','Bottled water','co_eatout',1,'[]');
update products set costing_method = 'fixed', cost = 0.3 where id = 'prd_c_fixed';
insert into products(id,name,company_id,price,ingredients,combo) values ('prd_c_meal','Burger Meal','co_eatout',11,'[]',
  '{"groups":[{"id":"g1","name":"Burger","pick":1,"items":[{"productId":"prd_c_burger"}]},{"id":"g2","name":"Side","pick":1,"items":[{"productId":"prd_c_fries"}]},{"id":"g3","name":"Drink","pick":2,"items":[{"productId":"prd_c_cola"},{"productId":"prd_c_fixed"}]}]}');
insert into modifiers(id,name,company_id) values ('mod_c','Burger extras','co_eatout') on conflict do nothing;
insert into modifier_options(id,modifier_id,name,price,company_id,ingredients) values
  ('opt_c_cheese','mod_c','Extra cheese',1,'co_eatout','[{"itemId":"inv_c_cheese","qty":1}]'),
  ('opt_c_noonion','mod_c','No onion',0,'co_eatout','[{"itemId":"inv_c_onion","action":"remove"}]') on conflict do nothing;

create temp table r(k text primary key, v jsonb);
-- 2 meals: burger with extra cheese and no onion, fries, 2 colas
insert into r values ('two', skwyd_line_usage('{"productId":"prd_c_meal","qty":2,"price":12,"options":[
  {"id":"cmb:g1:prd_c_burger:opt_c_cheese.opt_c_noonion","name":"Burger (Extra cheese, No onion)","price":1,"productId":"prd_c_burger","options":[{"id":"opt_c_cheese","name":"Extra cheese","price":1},{"id":"opt_c_noonion","name":"No onion","price":0}]},
  {"id":"cmb:g2:prd_c_fries","name":"Fries","price":0,"productId":"prd_c_fries"},
  {"id":"cmb:g3:prd_c_cola","name":"Cola","price":0,"productId":"prd_c_cola"},
  {"id":"cmb:g3:prd_c_cola","name":"Cola","price":0,"productId":"prd_c_cola"}]}', 'pickup'));
select 'bun per meal × 2: ' || case when (v->>'inv_c_bun')::numeric = 2 then 'ok' else 'FAIL ' || v::text end from r where k = 'two';
select 'patty × 2: ' || case when (v->>'inv_c_patty')::numeric = 2 then 'ok' else 'FAIL ' || v::text end from r where k = 'two';
select 'the burger''s own option adds cheese: ' || case when (v->>'inv_c_cheese')::numeric = 2 then 'ok' else 'FAIL ' || v::text end from r where k = 'two';
select 'the burger''s own option takes the onion off: ' || case when not v ? 'inv_c_onion' then 'ok' else 'FAIL ' || v::text end from r where k = 'two';
select 'fries potato (recipe units): ' || case when (v->>'inv_c_potato')::numeric = 400 then 'ok' else 'FAIL ' || v::text end from r where k = 'two';
select 'two colas per meal: ' || case when (v->>'inv_c_cola')::numeric = 4 then 'ok' else 'FAIL ' || v::text end from r where k = 'two';

-- a choice with a fixed cost item uses nothing; a choice without an item, or a nested combo choice, is skipped
insert into r values ('odd', skwyd_line_usage('{"productId":"prd_c_meal","qty":1,"price":11,"options":[
  {"id":"cmb:g3:prd_c_fixed","name":"Bottled water","price":0,"productId":"prd_c_fixed"},
  {"id":"cmb:g9:none","name":"Nothing"},
  {"id":"cmb:g1:prd_c_burger","name":"Burger","productId":"prd_c_burger","options":[{"id":"cmb:x:prd_c_cola","productId":"prd_c_cola"}]}]}', 'pickup'));
select 'fixed cost choice and nested combo choice add nothing: ' || case when v = '{"inv_c_bun": 1, "inv_c_onion": 1, "inv_c_patty": 1}'::jsonb then 'ok' else 'FAIL ' || v::text end from r where k = 'odd';

-- an ordinary item is unchanged
insert into r values ('plain', skwyd_line_usage('{"productId":"prd_c_burger","qty":3,"options":[{"id":"opt_c_cheese"}]}', 'pickup'));
select 'ordinary item with an option: ' || case when v = '{"inv_c_bun": 3, "inv_c_onion": 3, "inv_c_patty": 3, "inv_c_cheese": 3}'::jsonb then 'ok' else 'FAIL ' || v::text end from r where k = 'plain';

-- a closed order takes the meal's items off stock at the store
insert into orders(id, company_id, channel, type, status, branch_id, brand_id, items, total) values ('ord_c_1', 'co_eatout', 'pos', 'pickup', 'closed', 'br_hamra', 'brd_thewok',
  '[{"productId":"prd_c_meal","name":"Burger Meal","qty":1,"price":11,"options":[{"id":"cmb:g1:prd_c_burger","name":"Burger","price":0,"productId":"prd_c_burger"},{"id":"cmb:g2:prd_c_fries","name":"Fries","price":0,"productId":"prd_c_fries"},{"id":"cmb:g3:prd_c_cola","name":"Cola","price":0,"productId":"prd_c_cola"},{"id":"cmb:g3:prd_c_fixed","name":"Bottled water","price":0,"productId":"prd_c_fixed"}]}]', 11);
select 'order consumption has the meal''s items: ' || case when (select count(*) from jsonb_array_elements(items) e where e->>'itemId' in ('inv_c_bun','inv_c_patty','inv_c_onion','inv_c_potato','inv_c_cola')) = 5
  and (select (e->>'qty')::numeric from jsonb_array_elements(items) e where e->>'itemId' = 'inv_c_potato') = 0.2 then 'ok' else 'FAIL ' || items::text end
  from order_transactions where order_id = 'ord_c_1' and kind = 'consumption';

-- the web menu lists combos with their choices (2026-12-14-combos-online.sql; before it, combos were left out)
select 'web menu has the combo with its groups: ' || case when exists (select 1 from jsonb_array_elements(skwyd_public_menu('brd_thewok', null)->'products') p where p->>'id' = 'prd_c_meal' and jsonb_array_length(p->'combo'->'groups') = 3)
  and exists (select 1 from jsonb_array_elements(skwyd_public_menu('brd_thewok', null)->'products') p where p->>'id' = 'prd_c_burger' and p->'combo' = 'null'::jsonb) then 'ok' else 'FAIL' end;
rollback;
