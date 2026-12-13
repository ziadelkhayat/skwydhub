-- Who gets device activation codes (2026-12-13-device-codes.sql). Run after staff-private-tests.sql with the migration
-- applied; every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on

insert into devices(id,name,branch_id,company_id,code) values ('dev_new','New till','br_pin','co_eatout','482913');

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000a';
select 'owner gets the code: ' || case when (select code from skwyd_device_codes() where id = 'dev_new') = '482913' then 'ok' else 'FAIL' end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000e1';
select 'agent (even with the staff permission) gets none: ' || case when (select count(*) from skwyd_device_codes()) = 0 then 'ok' else 'FAIL' end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000f3';
select 'tablet gets none: ' || case when (select count(*) from skwyd_device_codes()) = 0 then 'ok' else 'FAIL' end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000f2';
select 'owner of another business gets none of these: ' || case when not exists (select 1 from skwyd_device_codes() where id = 'dev_new') then 'ok' else 'FAIL' end;
commit;
