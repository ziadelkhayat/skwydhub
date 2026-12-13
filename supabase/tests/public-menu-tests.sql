-- Ordering page data (2026-12-13-public-menu.sql, then 2026-12-13-public-menu-lock.sql): run after seed.sql,
-- multi-company-tests.sql and inventory-lock-tests.sql (for the cashier). Every line should end in "ok".
\set QUIET on
\pset tuples_only on
-- sample data: a web address for each brand, an online category and product in each business
update brands set slug = 'thewok' where id = 'brd_thewok';
update brands set slug = 'burgerco' where id = 'brd_b';
insert into categories(id,name,channel,product_ids,company_id) values ('cat_t_web','Web Menu','online','["prd_1"]','co_eatout'), ('cat_t_bweb','Burger Web','online','["prd_b"]','co_b') on conflict do nothing;
insert into products(id,name,price,company_id,active) values ('prd_t_hidden','Hidden (inactive)',5,'co_eatout',false) on conflict do nothing;

-- ===== a visitor on the ordering page
begin; set local role anon; set local test.uid = '';
select 'menu by web address is The Wok: ' || case when skwyd_public_menu(null,'TheWok')->'brand'->>'id' = 'brd_thewok' then 'ok' else 'FAIL' end;
select 'menu by id is the same brand: ' || case when skwyd_public_menu('brd_thewok')->'brand'->>'slug' = 'thewok' then 'ok' else 'FAIL' end;
select 'only The Wok''s business categories: ' || case when not exists (select 1 from jsonb_array_elements(skwyd_public_menu('brd_thewok')->'categories') c where c->>'id' = 'cat_t_bweb')
  and exists (select 1 from jsonb_array_elements(skwyd_public_menu('brd_thewok')->'categories') c where c->>'id' = 'cat_t_web') then 'ok' else 'FAIL' end;
select 'no Burger Co products: ' || case when not exists (select 1 from jsonb_array_elements(skwyd_public_menu('brd_thewok')->'products') p where p->>'id' like 'prd_b%') then 'ok' else 'FAIL' end;
select 'no inactive products: ' || case when not exists (select 1 from jsonb_array_elements(skwyd_public_menu('brd_thewok')->'products') p where p->>'id' = 'prd_t_hidden') then 'ok' else 'FAIL' end;
select 'unknown address gives nothing: ' || case when skwyd_public_menu(null,'nope') is null then 'ok' else 'FAIL' end;
select 'visitor lists brands directly: ' || case when count(*) = 0 then 'none ok' else 'FAIL (' || count(*) || ' brands)' end from brands;
select 'visitor reads products directly: ' || case when count(*) = 0 then 'none ok' else 'FAIL (' || count(*) || ' products)' end from products;
select 'visitor reads delivery zones directly: ' || case when count(*) = 0 then 'none ok' else 'FAIL' end from delivery_zones;
commit;

-- ===== staff read as before
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';
select 'cashier reads own products: ' || case when count(*) > 0 and bool_and(company_id = 'co_eatout') then 'ok' else 'FAIL' end from products;
select 'cashier doesn''t see inactive products: ' || case when count(*) = 0 then 'ok' else 'FAIL' end from products where id = 'prd_t_hidden';
select 'cashier reads own brands: ' || case when count(*) > 0 and bool_and(company_id = 'co_eatout') then 'ok' else 'FAIL' end from brands;
commit;
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000a';
select 'owner sees inactive products: ' || case when count(*) = 1 then 'ok' else 'FAIL' end from products where id = 'prd_t_hidden';
commit;

-- the site icon lookup: name and logo of one brand only
begin; set local role anon;
select case when (public.skwyd_public_brand(p_slug => 'THEWOK') ->> 'id') = 'brd_thewok' then 'ok   ' else 'FAIL ' end || 'brand lookup by address';
select case when public.skwyd_public_brand(p_slug => 'no-such') is null then 'ok   ' else 'FAIL ' end || 'unknown address gives nothing';
select case when (public.skwyd_public_brand('brd_thewok') ?| array['company_id','settings']) then 'FAIL ' else 'ok   ' end || 'brand lookup shows only name and logo';
commit;
