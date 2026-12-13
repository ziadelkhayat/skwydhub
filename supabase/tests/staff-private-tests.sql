-- Who sees employees' pay and personal details (2026-12-13-staff-private.sql), and the lock (2026-12-13-tablet-lock.sql).
-- Run after seed.sql and staff-pins-tests.sql with both migrations applied; every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on

insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e1','hr@eatout.test'), ('00000000-0000-0000-0000-0000000000e2','cc@eatout.test');
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000e1','Hana','agent'),
  ('co_eatout','00000000-0000-0000-0000-0000000000e2','Carl','agent');
insert into roles(id,name,company_id,permissions) values ('role_hr','HR','co_eatout',array['bo_staff']), ('role_cc','Call center','co_eatout',array['bo_callcenter']);
insert into staff_users(id,name,company_id,user_id,role_ids,pay_rate,birth_date) values
  ('usr_hr','Hana','co_eatout','00000000-0000-0000-0000-0000000000e1','["role_hr"]',900,'1990-01-01'),
  ('usr_cc','Carl','co_eatout','00000000-0000-0000-0000-0000000000e2','[]',500,'1995-05-05');
update staff_users set role_id = 'role_cc' where id = 'usr_cc';
update staff_users set pay_rate = 700 where id = 'usr_p1';

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000a';
select 'owner sees pay: ' || case when (select pay_rate from skwyd_staff_private() where id = 'usr_cc') = 500 and not exists (select 1 from skwyd_staff_private() where id = 'usr_p1') then 'ok' else 'FAIL' end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000e1';
select 'agent with the staff permission sees pay: ' || case when (select pay_rate from skwyd_staff_private() where id = 'usr_cc') = 500 then 'ok' else 'FAIL' end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000e2';
select 'call-center agent sees none: ' || case when (select count(*) from skwyd_staff_private()) = 0 then 'ok' else 'FAIL' end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000f3';
select 'tablet sees none: ' || case when (select count(*) from skwyd_staff_private()) = 0 then 'ok' else 'FAIL' end;
commit;

begin; set local role anon; set local test.uid = '';
select 'signed out may not call it: ' || case when not has_function_privilege('anon', 'skwyd_staff_private()', 'execute') then 'ok' else 'FAIL' end;
commit;
