-- Team app leave and driver payments (2026-12-13-team-leave-delivery.sql).
-- Run after seed.sql with the migration applied; every line should end in "ok".
\set ON_ERROR_STOP 1
\pset tuples_only on

insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000d1','driver@eatout.test') on conflict (id) do nothing;
insert into staff_users(id,name,company_id,app_uid,role_ids,leave_days) values ('usr_d1','Dani','co_eatout','00000000-0000-0000-0000-0000000000d1','[]',15);
insert into payment_methods(id,name,type,company_id) values ('pm_cash_t','Cash','cash','co_eatout') on conflict do nothing;
insert into orders(id,channel,company_id,branch_id,type,status,total,driver_id,driver_status,payment) values
  ('o_paid','pos','co_eatout',(select id from branches where company_id='co_eatout' limit 1),'delivery','active',20,'usr_d1','picked','{"method":"Card","type":"card","tendered":20}'),
  ('o_cod','pos','co_eatout',(select id from branches where company_id='co_eatout' limit 1),'delivery','active',15,'usr_d1','picked',null);

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000d1';
select 'delivered: ' || case when (skwyd_drv_action('o_paid','delivered')->>'ok')::boolean and (skwyd_drv_action('o_cod','delivered')->>'ok')::boolean then 'ok' else 'FAIL' end;
select 'leave request: ' || case when (skwyd_team_request('{"kind":"leave","leaveType":"annual","from":"2026-12-20","to":"2026-12-22"}')->>'ok')::boolean then 'ok' else 'FAIL' end;
commit;

select 'a paid delivery keeps its payment: ' || case when (select payment->>'type' from orders where id='o_paid') = 'card' then 'ok' else 'FAIL' end;
select 'an unpaid delivery is cash: ' || case when (select payment->>'type' from orders where id='o_cod') = 'cash' and (select (payment->>'tendered')::numeric from orders where id='o_cod') = 15 then 'ok' else 'FAIL' end;
select 'app leave is saved as time off: ' || case when (select kind from staff_requests where employee_id='usr_d1') = 'time_off' then 'ok' else 'FAIL' end;
update staff_requests set status='approved' where employee_id='usr_d1';
insert into staff_requests(id,company_id,employee_id,kind,leave_type,from_day,to_day,status,deleted) values ('rq_bo','co_eatout','usr_d1','time_off','sick','2026-12-01','2026-12-01','approved',false);

begin; set local role authenticated; set local test.uid = '00000000-0000-0000-0000-0000000000d1';
select 'used this year counts annual leave only: ' || case when (skwyd_team_me()->>'leaveUsed')::numeric = 3 then 'ok' else 'FAIL ' || (skwyd_team_me()->>'leaveUsed') end;
commit;
