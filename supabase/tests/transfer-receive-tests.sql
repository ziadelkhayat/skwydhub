-- Stock transfers (2026-12-13-transfer-receive.sql): run after seed.sql and the migration. Rolled back.
-- Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
-- sample data (as the database owner): a cashier at Eat Out, two items, stock at Hamra, three sent transfers to warehouse X
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000cc','cashier@eatout.test') on conflict do nothing;
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000cc','Cara','cashier') on conflict do nothing;
insert into inventory_items(id,name,company_id,cost) values ('inv_tr_rice','Rice','co_eatout',2), ('inv_tr_oil','Oil','co_eatout',5), ('inv_tr_salt','Salt','co_eatout',1) on conflict do nothing;
insert into stock_counts(branch_id,item_id,qty,company_id,counted_at) values
  ('br_hamra','inv_tr_rice',100,'co_eatout',now() - interval '1 day'), ('br_hamra','inv_tr_oil',50,'co_eatout',now() - interval '1 day'),
  ('wh_x','inv_tr_rice',5,'co_eatout',now() - interval '1 day');
insert into inventory_docs(id,kind,status,location_id,dest_id,items,company_id,ref) values
  ('idoc_tr_a','transfer','draft','br_hamra','wh_x','[{"itemId":"inv_tr_rice","qty":10},{"itemId":"inv_tr_oil","qty":4}]','co_eatout','TR-A'),
  ('idoc_tr_b','transfer','draft','br_hamra','wh_x','[{"itemId":"inv_tr_rice","qty":3}]','co_eatout','TR-B'),
  ('idoc_tr_c','transfer','draft','br_hamra','wh_x','[{"itemId":"inv_tr_oil","qty":2}]','co_eatout','TR-C');
create function pg_temp.now_qty(l text, i text) returns numeric language sql as $$ select qty from stock_counts where branch_id = l and item_id = i order by counted_at desc, id desc limit 1 $$;
create function pg_temp.fails(q text) returns text language plpgsql as $$ begin execute q; return 'allowed'; exception when others then return 'refused (' || sqlerrm || ')'; end $$;
grant execute on function pg_temp.now_qty(text,text), pg_temp.fails(text) to authenticated;

set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';
select skwyd_doc_action('idoc_tr_a','send','Cara') is not null;
reset role; update stock_counts set counted_at = counted_at - interval '1 minute' where item_id like 'inv_tr_%'; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';  -- time passes
select skwyd_doc_action('idoc_tr_b','send','Cara') is not null;
reset role; update stock_counts set counted_at = counted_at - interval '1 minute' where item_id like 'inv_tr_%'; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';  -- time passes
select skwyd_doc_action('idoc_tr_c','send','Cara') is not null;
select 'sent: Hamra rice 100 → 87: ' || case when pg_temp.now_qty('br_hamra','inv_tr_rice') = 87 then 'ok' else 'FAIL ' || pg_temp.now_qty('br_hamra','inv_tr_rice') end;

reset role; update stock_counts set counted_at = counted_at - interval '1 minute' where item_id like 'inv_tr_%'; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';  -- time passes
-- receiving more than sent is refused, and nothing changes
select 'receive 12 rice of 10 sent: ' || case when r like 'refused%more than was sent%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_doc_action('idoc_tr_a','receive','Wael','[{"itemId":"inv_tr_rice","qty":12},{"itemId":"inv_tr_oil","qty":4}]')$q$) r;
select 'receive an item that wasn''t sent: ' || case when r like 'refused%wasn''t sent%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_doc_action('idoc_tr_a','receive','Wael','[{"itemId":"inv_tr_salt","qty":1}]')$q$) r;
select 'receive below 0: ' || case when r like 'refused%below 0%' then 'refused ok' else 'FAIL ' || r end
  from pg_temp.fails($q$select skwyd_doc_action('idoc_tr_a','receive','Wael','[{"itemId":"inv_tr_rice","qty":-1}]')$q$) r;
select 'still pending after the refusals: ' || case when status = 'pending' then 'ok' else 'FAIL ' || status end from inventory_docs where id = 'idoc_tr_a';

-- receive 8 of 10 rice and all 4 oil: warehouse rice 5 + 10 in − 2 loss = 13
select skwyd_doc_action('idoc_tr_a','receive','Wael','[{"itemId":"inv_tr_rice","qty":8},{"itemId":"inv_tr_oil","qty":4}]') is not null;
select 'warehouse rice is 13: ' || case when pg_temp.now_qty('wh_x','inv_tr_rice') = 13 then 'ok' else 'FAIL ' || pg_temp.now_qty('wh_x','inv_tr_rice') end;
select 'warehouse oil is 4: ' || case when pg_temp.now_qty('wh_x','inv_tr_oil') = 4 then 'ok' else 'FAIL ' || pg_temp.now_qty('wh_x','inv_tr_oil') end;
select 'lines keep sent and received: ' || case when items = '[{"itemId":"inv_tr_rice","ordered":10,"qty":8},{"itemId":"inv_tr_oil","ordered":4,"qty":4}]'::jsonb then 'ok' else 'FAIL ' || items::text end
  from inventory_docs where id = 'idoc_tr_a';
select 'history shows in +10 then loss −2: ' || case when string_agg(delta || ' ' || note, ' | ' order by counted_at, id) = '10 Transfer in from br_hamra | -2 Transfer loss: sent 10, received 8' then 'ok' else 'FAIL ' || string_agg(delta || ' ' || note, ' | ' order by counted_at, id) end
  from skwyd_inv_history(now() - interval '2 hours', now() + interval '1 hour', 'wh_x', 'inv_tr_rice');
select 'no loss row for oil (all arrived): ' || case when count(*) = 0 then 'ok' else 'FAIL' end
  from skwyd_inv_history(now() - interval '2 hours', now() + interval '1 hour', 'wh_x', 'inv_tr_oil') where note like 'Transfer loss%';
select 'received twice: ' || case when r like 'refused%' then 'refused ok' else 'FAIL ' || r end from pg_temp.fails($q$select skwyd_doc_action('idoc_tr_a','receive','Wael')$q$) r;

reset role; update stock_counts set counted_at = counted_at - interval '1 minute' where item_id like 'inv_tr_%'; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';  -- time passes
-- receive without lines: everything that was sent arrives
select skwyd_doc_action('idoc_tr_b','receive','Wael') is not null;
select 'receive all: warehouse rice 13 + 3 = 16: ' || case when pg_temp.now_qty('wh_x','inv_tr_rice') = 16 then 'ok' else 'FAIL ' || pg_temp.now_qty('wh_x','inv_tr_rice') end;

reset role; update stock_counts set counted_at = counted_at - interval '1 minute' where item_id like 'inv_tr_%'; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';  -- time passes
-- cancel a sent transfer: the oil goes back to Hamra (50 − 4 − 2 + 2 = 46)
select skwyd_doc_action('idoc_tr_c','cancel','Cara') is not null;
select 'cancel: Hamra oil back to 46: ' || case when pg_temp.now_qty('br_hamra','inv_tr_oil') = 46 then 'ok' else 'FAIL ' || pg_temp.now_qty('br_hamra','inv_tr_oil') end;
select 'cancel: marked declined: ' || case when status = 'rejected' then 'ok' else 'FAIL ' || status end from inventory_docs where id = 'idoc_tr_c';
select 'cancel: warehouse got no oil from it: ' || case when pg_temp.now_qty('wh_x','inv_tr_oil') = 4 then 'ok' else 'FAIL' end;
select 'cancel twice: ' || case when r like 'refused%' then 'refused ok' else 'FAIL ' || r end from pg_temp.fails($q$select skwyd_doc_action('idoc_tr_c','cancel','Cara')$q$) r;
select 'cancel a received transfer: ' || case when r like 'refused%' then 'refused ok' else 'FAIL ' || r end from pg_temp.fails($q$select skwyd_doc_action('idoc_tr_a','cancel','Cara')$q$) r;
select 'decline a sent transfer still refused: ' || case when r like 'refused%' then 'refused ok' else 'FAIL ' || r end from pg_temp.fails($q$select skwyd_doc_action('idoc_tr_b','reject','Cara')$q$) r;
rollback;
