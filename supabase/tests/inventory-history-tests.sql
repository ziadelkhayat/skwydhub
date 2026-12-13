-- Inventory history (2026-12-13-inventory-history-all.sql): run after seed.sql and the migration. Rolled back.
-- Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
-- sample data (as the database owner): a cashier at Eat Out and 3,200 stock changes saved at the same moment (one big count)
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000cc','cashier@eatout.test') on conflict do nothing;
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000cc','Cara','cashier') on conflict do nothing;
insert into inventory_items(id,name,company_id,cost) select 'inv_h_' || g, 'Item ' || g, 'co_eatout', 1 from generate_series(1, 3200) g on conflict do nothing;
insert into stock_counts(branch_id,item_id,qty,company_id,counted_at) select 'br_hamra', 'inv_h_' || g, g, 'co_eatout', '2026-12-10 09:00+00' from generate_series(1, 3200) g;
create temp table h_pages(id text, pg int); grant all on h_pages to authenticated;
set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';
select case when count(*) = 3200 then 'all 3,200 changes of the day come back: ok' else 'all 3,200 changes of the day come back: FAIL (' || count(*) || ')' end
  from skwyd_inv_history('2026-12-10 00:00+00', '2026-12-10 23:59+00');
-- read 1,000 at a time, as the portal does (PostgREST adds limit/offset around the function)
insert into h_pages select id, 0 from skwyd_inv_history('2026-12-10 00:00+00', '2026-12-10 23:59+00') limit 1000 offset 0;
insert into h_pages select id, 1 from skwyd_inv_history('2026-12-10 00:00+00', '2026-12-10 23:59+00') limit 1000 offset 1000;
insert into h_pages select id, 2 from skwyd_inv_history('2026-12-10 00:00+00', '2026-12-10 23:59+00') limit 1000 offset 2000;
insert into h_pages select id, 3 from skwyd_inv_history('2026-12-10 00:00+00', '2026-12-10 23:59+00') limit 1000 offset 3000;
select case when count(*) = 3200 and count(distinct id) = 3200 then 'read 1,000 at a time: every change once: ok' else 'read 1,000 at a time: FAIL (' || count(*) || ' rows, ' || count(distinct id) || ' different)' end from h_pages;
select case when count(*) = 1 then 'one change for one item: ok' else 'one change for one item: FAIL (' || count(*) || ')' end
  from skwyd_inv_history('2026-12-10 00:00+00', '2026-12-10 23:59+00', 'br_hamra', 'inv_h_7');
select case when count(*) = 0 then 'another day: nothing: ok' else 'another day: FAIL (' || count(*) || ')' end
  from skwyd_inv_history('2026-12-11 00:00+00', '2026-12-11 23:59+00');
reset role;
set local test.uid = '00000000-0000-0000-0000-000000000099';
set local role authenticated;
select case when count(*) = 0 then 'not staff: nothing: ok' else 'not staff: FAIL (' || count(*) || ')' end
  from skwyd_inv_history('2026-12-10 00:00+00', '2026-12-10 23:59+00');
rollback;
