-- Kitchen display (2026-12-14-kitchen-display.sql): run after seed.sql and the migration. Rolled back. Every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on
\set QUIET on
begin;
insert into orders(id, company_id, channel, type, status, branch_id, brand_id, items, total)
  values ('kd_1', 'co_eatout', 'pos', 'pickup', 'active', 'br_hamra', 'brd_thewok', '[{"productId":"prd_1","name":"Burger","price":10,"qty":2}]', 20);
select 'a new order starts with no kitchen progress: ' || case when kds = '{}'::jsonb then 'ok' else 'FAIL ' || kds::text end from orders where id = 'kd_1';
update orders set kds = '{"grill":{"done":{"prd_1||":2},"at":"2026-12-14T10:00:00Z"}}' where id = 'kd_1';
update orders set kds = '{"bar":{"done":{"prd_9||":1}}}' where id = 'kd_1';
select 'two stations are both kept: ' || case when kds ? 'grill' and kds ? 'bar' then 'ok' else 'FAIL ' || kds::text end from orders where id = 'kd_1';
update orders set kds = '{"grill":{"done":{}}}' where id = 'kd_1';
select 'a station replaces only its own entry (recall): ' || case when kds->'grill' = '{"done":{}}' and kds->'bar'->'done'->>'prd_9||' = '1' then 'ok' else 'FAIL ' || kds::text end from orders where id = 'kd_1';
update orders set kds = '{"bar":null}' where id = 'kd_1';
select 'a station sent as null is removed: ' || case when not kds ? 'bar' and kds ? 'grill' then 'ok' else 'FAIL ' || kds::text end from orders where id = 'kd_1';
update orders set notes = 'no onions', kds = '{}' where id = 'kd_1';
select 'another change keeps the kitchen''s progress: ' || case when kds ? 'grill' then 'ok' else 'FAIL ' || kds::text end from orders where id = 'kd_1';
update orders set status = 'closed', payment = '{"method":"Cash"}' where id = 'kd_1';
update orders set kds = '{"grill":{"done":{"prd_1||":2},"at":"2026-12-14T10:05:00Z"}}' where id = 'kd_1';
select 'a paid order can still be bumped: ' || case when kds->'grill'->>'at' = '2026-12-14T10:05:00Z' then 'ok' else 'FAIL ' || kds::text end from orders where id = 'kd_1';
rollback;
