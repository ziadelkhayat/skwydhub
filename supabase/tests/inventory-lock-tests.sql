-- Inventory lock (2026-12-13-inventory-lock.sql): run after seed.sql, multi-company-tests.sql and the migration.
-- Every line should end in "ok".
\set ON_ERROR_STOP 0
\pset tuples_only on
\set QUIET on

-- sample data (as the database owner): a cashier at Eat Out, inventory items for Eat Out and Burger Co, documents in each state
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000cc','cashier@eatout.test') on conflict do nothing;
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000cc','Cara','cashier') on conflict do nothing;
insert into inventory_items(id,name,company_id,cost) values ('inv_t_rice','Rice','co_eatout',2), ('inv_t_oil','Oil','co_eatout',5), ('inv_t_bun','Bun (Burger Co)','co_b',1) on conflict do nothing;
insert into stock_counts(branch_id,item_id,qty,company_id,counted_at) values ('br_hamra','inv_t_rice',10,'co_eatout',now() - interval '1 day');
insert into inventory_docs(id,kind,status,location_id,dest_id,items,company_id,ref) values
  ('idoc_t_draft','quantity','draft','br_hamra',null,'[{"itemId":"inv_t_rice","qty":1}]','co_eatout',null),
  ('idoc_t_pend','transfer','pending','br_hamra','wh_x','[{"itemId":"inv_t_rice","qty":2}]','co_eatout','TR-T1'),
  ('idoc_t_closed','quantity','closed','br_hamra',null,'[{"itemId":"inv_t_rice","qty":1}]','co_eatout','QA-T1'),
  ('idoc_t_cost','cost','draft',null,null,'[{"itemId":"inv_t_oil","cost":7.5}]','co_eatout',null),
  ('idoc_t_count','spot','draft','br_hamra',null,'[{"itemId":"inv_t_rice","qty":4}]','co_eatout',null),
  ('idoc_t_po','purchase','pending','br_hamra',null,'[{"itemId":"inv_t_rice","qty":20}]','co_eatout','PO-T1'),
  ('idoc_t_sneak','cost','draft',null,null,'[{"itemId":"inv_t_bun","cost":99}]','co_eatout',null)
  on conflict do nothing;
update inventory_docs set reason = 'count' where id = 'idoc_t_count';
update inventory_docs set reason = 'po', supplier_id = 'sup_x' where id = 'idoc_t_po';

-- ===== as the cashier
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';
select 'cashier role is cashier: ' || case when staff_role() = 'cashier' then 'ok' else 'FAIL ' || coalesce(staff_role(),'null') end;
do $$ begin insert into stock_counts(branch_id,item_id,qty) values ('br_hamra','inv_t_rice',999); raise notice 'cashier sets stock directly: FAIL (allowed)';
  exception when others then raise notice 'cashier sets stock directly: blocked ok'; end $$;
update inventory_docs set status = 'rejected' where id = 'idoc_t_pend';
update inventory_docs set deleted = true where id = 'idoc_t_closed';
update inventory_docs set items = '[{"itemId":"inv_t_rice","qty":3}]' where id = 'idoc_t_draft';
do $$ begin insert into inventory_docs(kind,status,location_id,items) values ('quantity','closed','br_hamra','[]'); raise notice 'cashier creates a closed document: FAIL (allowed)';
  exception when others then raise notice 'cashier creates a closed document: blocked ok'; end $$;
select 'cashier closes a cost adjustment: ' || (skwyd_close_inv_doc('idoc_t_cost','Cara')->>'items') || ' item ok';
select 'cashier submits an inventory count: ' || (skwyd_close_inv_doc('idoc_t_count','Cara')->>'items') || ' item ok';
select 'cashier approves a purchase order: ' || case when skwyd_doc_action('idoc_t_po','approve','Cara') ? 'purchase' then 'ok' else 'FAIL' end;
do $$ begin perform skwyd_close_inv_doc('idoc_t_sneak','Cara'); raise notice 'document with another business''s item: FAIL (closed)';
  exception when others then raise notice 'document with another business''s item: blocked ok (%)', sqlerrm; end $$;
commit;

-- ===== as owner B (Burger Co): Eat Out's documents don't exist for them
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000b';
do $$ begin perform skwyd_close_inv_doc('idoc_t_draft','Bob'); raise notice 'owner B closes an Eat Out document: FAIL';
  exception when others then raise notice 'owner B closes an Eat Out document: blocked ok (%)', sqlerrm; end $$;
do $$ begin perform skwyd_doc_action('idoc_t_pend','reject','Bob'); raise notice 'owner B declines an Eat Out transfer: FAIL';
  exception when others then raise notice 'owner B declines an Eat Out transfer: blocked ok (%)', sqlerrm; end $$;
commit;

-- ===== as owner A: direct stock rows and document edits still work
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000a';
do $$ begin insert into stock_counts(branch_id,item_id,qty) values ('br_hamra','inv_t_oil',3); raise notice 'owner sets stock directly: allowed ok';
  exception when others then raise notice 'owner sets stock directly: FAIL (%)', sqlerrm; end $$;
commit;

-- ===== results (as the database owner)
select 'pending transfer still pending: ' || case when status = 'pending' then 'ok' else 'FAIL ' || status end from inventory_docs where id = 'idoc_t_pend';
select 'closed document not hidden: ' || case when not deleted then 'ok' else 'FAIL' end from inventory_docs where id = 'idoc_t_closed';
select 'cashier edited own draft: ' || case when items->0->>'qty' = '3' then 'ok' else 'FAIL' end from inventory_docs where id = 'idoc_t_draft';
select 'cost adjustment changed the cost: ' || case when cost = 7.5 then 'ok' else 'FAIL ' || cost end from inventory_items where id = 'inv_t_oil';
select 'count set the stock to 4: ' || case when qty = 4 then 'ok' else 'FAIL ' || qty end from stock_counts where branch_id = 'br_hamra' and item_id = 'inv_t_rice' order by counted_at desc limit 1;
select 'count is closed: ' || case when status = 'closed' then 'ok' else 'FAIL ' || status end from inventory_docs where id = 'idoc_t_count';
select 'PO closed and linked to a purchasing draft: ' || case when p.status = 'closed' and d.kind = 'purchase' and d.status = 'draft' and d.company_id = 'co_eatout' and (d.items->0->>'cost')::numeric = 2 then 'ok' else 'FAIL' end
  from inventory_docs p join inventory_docs d on d.id = p.linked_id where p.id = 'idoc_t_po';
select 'Burger Co item untouched: ' || case when cost = 1 then 'ok' else 'FAIL ' || cost end from inventory_items where id = 'inv_t_bun';
