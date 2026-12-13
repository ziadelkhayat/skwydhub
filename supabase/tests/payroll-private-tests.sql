-- Payroll privacy (2026-12-13-payroll-private.sql): run after seed.sql, multi-company-tests.sql, inventory-lock-tests.sql
-- (for the cashier) and the migration. Every line should end in "ok".
\pset tuples_only on
\set QUIET on
insert into settings(id,data,company_id) values ('payroll_2026-11','{"lines":{"usr_1":{"bonus":100}}}','co_eatout'), ('payroll_settings','{"otRate":1.5}','co_eatout'), ('timeclock','{"open":{}}','co_eatout') on conflict do nothing;
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000cc';
select 'cashier reads payroll: ' || case when count(*) = 0 then 'hidden ok' else 'FAIL' end from settings where id like 'payroll%';
select 'cashier still reads the time clock: ' || case when count(*) = 1 then 'ok' else 'FAIL' end from settings where id = 'timeclock';
commit;
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000a';
select 'owner reads payroll: ' || case when count(*) = 2 then 'ok' else 'FAIL ' || count(*) end from settings where id like 'payroll%';
commit;
begin; set local role anon; set local test.uid = '';
select 'visitor reads payroll: ' || case when count(*) = 0 then 'hidden ok' else 'FAIL' end from settings where id like 'payroll%';
commit;
