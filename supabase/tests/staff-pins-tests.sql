-- Who gets PIN hashes (2026-12-12-staff-pins.sql). Run after seed.sql and the migration; every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on

insert into companies(id,name) values ('co_p','Pin Co') on conflict do nothing;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000f1','agent@eatout.test'),
  ('00000000-0000-0000-0000-0000000000f2','owner@pin.test'), ('00000000-0000-0000-0000-0000000000f3','till@eatout.test');
insert into staff(company_id,user_id,name,role) values ('co_eatout','00000000-0000-0000-0000-0000000000f1','Agnes','agent'),
  ('co_p','00000000-0000-0000-0000-0000000000f2','Pia','owner');
update staff_users set pin_hash = 'hash_a1' where id = 'usr_1';
insert into staff_users(id,name,company_id,pin_hash) values ('usr_a2','Cashier A','co_eatout','hash_a2'),
  ('usr_a3','Gone A','co_eatout','hash_a3'), ('usr_a4','No PIN A','co_eatout',null), ('usr_p1','Cashier P','co_p','hash_p1');
update staff_users set deleted = true where id = 'usr_a3';
insert into branches(id,name,company_id) values ('br_pin','Till store','co_eatout') on conflict do nothing;
insert into devices(id,name,branch_id,company_id,auth_uid,activated_at) values ('dev_pin','Till','br_pin','co_eatout','00000000-0000-0000-0000-0000000000f3',now());

select 'has_pin follows pin_hash: ' || case when (select string_agg(id || '=' || has_pin, ',' order by id) from staff_users where id in ('usr_a2','usr_a4')) = 'usr_a2=true,usr_a4=false' then 'ok' else 'FAIL' end;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-00000000000a';
select 'owner A gets A''s live PINs: ' || case when (select string_agg(id, ',' order by id) from skwyd_pins()) = 'usr_1,usr_a2' then 'ok' else 'FAIL ' || coalesce((select string_agg(id, ',' order by id) from skwyd_pins()), '-') end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000f1';
select 'agent A gets none: ' || case when (select count(*) from skwyd_pins()) = 0 then 'ok' else 'FAIL' end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000f3';
select 'tablet A gets A''s live PINs: ' || case when (select string_agg(id, ',' order by id) from skwyd_pins()) = 'usr_1,usr_a2' then 'ok' else 'FAIL ' || coalesce((select string_agg(id, ',' order by id) from skwyd_pins()), '-') end;
commit;

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000f2';
select 'owner of another business gets only theirs: ' || case when (select string_agg(id, ',' order by id) from skwyd_pins()) = 'usr_p1' then 'ok' else 'FAIL' end;
commit;

begin; set local role anon; set local test.uid = '';
select 'signed out gets none: ' || case when (select count(*) from skwyd_pins()) = 0 then 'ok' else 'FAIL' end;
commit;
