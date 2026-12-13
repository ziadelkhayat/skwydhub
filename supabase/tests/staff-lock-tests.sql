-- The staff lock (2026-12-13-staff-lock.sql). Run after staff-pins-tests.sql and staff-private-tests.sql with the lock applied.
-- The two "FAIL ... read" lines must not appear: each should be "ERROR: permission denied for table staff_users"; every other line ends in "ok".
\pset tuples_only on
\set ON_ERROR_STOP 0
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000e2';
select 'FAIL call-center agent read pay ' || count(pay_rate) from staff_users;
rollback;
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000e2';
select 'FAIL call-center agent read pin ' || count(pin_hash) from staff_users;
rollback;
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000e2';
select 'agent reads the back office staff columns: ' || case when count(*) > 0 then 'ok' else 'FAIL' end from (select id,name,email,phone,employee_no,role_id,branch_ids,has_pin,active,user_id,deleted,created_at,role_ids,language,display_localized,role,company_id,uid,job_title,username,app_uid from staff_users) x;
rollback;
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000f3';
select 'tablet reads the POS staff columns: ' || case when count(*) > 0 then 'ok' else 'FAIL' end from (select id,name,phone,employee_no,job_title,role,role_id,role_ids,branch_ids,active,deleted,language,display_localized,user_id,created_at,has_pin from staff_users) x;
select 'tablet still gets PINs: ' || case when (select count(*) from skwyd_pins()) = 2 then 'ok' else 'FAIL' end;
rollback;
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000e1';
select 'HR agent still gets pay after the lock: ' || case when (select pay_rate from skwyd_staff_private() where id = 'usr_cc') = 500 then 'ok' else 'FAIL' end;
rollback;
begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000a';
update staff_users set pay_rate = 650, pin_hash = 'h2' where id = 'usr_cc';
select 'owner can still change pay and PIN: ' || case when (select pay_rate from skwyd_staff_private() where id = 'usr_cc') = 650 then 'ok' else 'FAIL' end;
rollback;
