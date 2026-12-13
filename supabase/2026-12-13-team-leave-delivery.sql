-- Team app leave and driver payments (13 December 2026)
--
-- 1. Leave from the Team app was saved as kind 'leave', but the back office (Team, Payroll, annual balance)
--    only counts kind 'time_off'. So leave approved from an app request never reached payroll, and the app's
--    "Used this year" ignored leave entered in the back office. The app's leave requests are now saved as
--    'time_off' (old 'leave' rows are converted), and "Used this year" counts approved annual leave of either
--    kind, the days the back office counts for the same balance.
-- 2. When a driver marked a delivery delivered, the order's payment was replaced with cash unless the order was
--    already closed. A delivery the store had already charged (card, house account...) was booked as cash.
--    A payment that's already on the order is now kept; cash is only filled in when there is none.

update public.staff_requests set kind = 'time_off' where kind = 'leave';

create or replace function public.skwyd_team_request(p jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare e staff_users; k text := p->>'kind'; sh staff_shifts;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  if k not in ('leave','swap','other') then return jsonb_build_object('error', 'Choose a request type.'); end if;
  if k = 'swap' then
    select * into sh from staff_shifts where id = p->>'shiftId' and employee_id = e.id and coalesce(deleted,false) = false;
    if sh.id is null then return jsonb_build_object('error', 'Choose one of your shifts.'); end if;
    if not exists (select 1 from staff_users where id = p->>'swapWith' and company_id = e.company_id and coalesce(deleted,false) = false) then return jsonb_build_object('error', 'Choose a colleague.'); end if;
    if exists (select 1 from staff_requests where shift_id = sh.id and status = 'pending' and coalesce(deleted,false) = false) then return jsonb_build_object('error', 'This shift already has a swap waiting for approval.'); end if;
  end if;
  if k = 'leave' and (nullif(p->>'from','') is null or nullif(p->>'to','') is null or (p->>'to')::date < (p->>'from')::date) then return jsonb_build_object('error', 'Choose the dates.'); end if;
  insert into staff_requests (id, company_id, employee_id, kind, leave_type, from_day, to_day, shift_id, swap_with, note, status, branch_id, deleted)
  values ('rq_' || replace(gen_random_uuid()::text,'-',''), e.company_id, e.id, case when k = 'leave' then 'time_off' else k end, nullif(p->>'leaveType',''),
    case when k = 'swap' then sh.day else nullif(p->>'from','')::date end, case when k = 'swap' then sh.day else nullif(p->>'to','')::date end,
    case when k = 'swap' then sh.id end, case when k = 'swap' then p->>'swapWith' end, left(nullif(trim(p->>'note'),''), 500), 'pending',
    coalesce(sh.branch_id, e.branch_ids[1]), false);
  return jsonb_build_object('ok', true);
end $function$;

create or replace function public.skwyd_team_me()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare e staff_users; tc jsonb; used numeric;
begin
  e := skwyd_team_emp(); if e.id is null then return null; end if;
  select data into tc from settings where id = 'timeclock' and company_id = e.company_id;
  select coalesce(sum(greatest(1, (coalesce(to_day, from_day) - from_day) + 1)), 0) into used from staff_requests
    where employee_id = e.id and kind in ('time_off', 'leave') and coalesce(leave_type, 'annual') = 'annual' and status = 'approved'
      and coalesce(deleted,false) = false and extract(year from from_day) = extract(year from now() at time zone 'Asia/Beirut');
  return jsonb_build_object('id', e.id, 'name', e.name, 'jobTitle', e.job_title, 'employeeNo', e.employee_no, 'username', e.username,
    'leaveDays', e.leave_days, 'leaveUsed', used, 'canChat', skwyd_perm(e, 'app_chat'), 'canGroup', skwyd_perm(e, 'app_groups'), 'canChannel', skwyd_perm(e, 'app_channels'),
    'company', (select data->>'name' from settings where id = 'company' and company_id = e.company_id),
    'open', tc->'open'->e.id,
    'branches', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'lat', b.lat, 'lng', b.lng) order by b.name) from branches b
       where b.company_id = e.company_id and b.active is not false and (coalesce(cardinality(e.branch_ids),0) = 0 or b.id = any(e.branch_ids))), '[]'::jsonb));
end $function$;

create or replace function public.skwyd_drv_action(p_order text, p_action text, p_photo text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare e staff_users; o orders; pm record; sh text;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  select * into o from orders where id = p_order and company_id = e.company_id and driver_id = e.id for update;
  if o.id is null then return jsonb_build_object('error', 'This order is no longer assigned to you.'); end if;
  if p_action = 'accept' then
    if o.driver_status <> 'assigned' then return jsonb_build_object('error', 'Already answered.'); end if;
    update orders set driver_status = 'accepted', driver_accepted_at = now(), updated_at = now() where id = o.id;
  elsif p_action = 'decline' then
    if o.driver_status not in ('assigned','accepted') then return jsonb_build_object('error', 'The order already left the branch.'); end if;
    update orders set driver_status = 'declined', driver_id = null, driver_name = e.name || ' (declined)', updated_at = now() where id = o.id;
  elsif p_action = 'picked' then
    if o.driver_status <> 'accepted' then return jsonb_build_object('error', 'Accept the order first.'); end if;
    if coalesce(p_photo, '') = '' then return jsonb_build_object('error', 'Take a picture of the order.'); end if;
    update orders set driver_status = 'picked', picked_at = now(), pickup_photo = p_photo, dispatched_at = coalesce(dispatched_at, now()), dispatched_by = coalesce(dispatched_by, e.name), updated_at = now() where id = o.id;
  elsif p_action = 'delivered' then
    if o.driver_status <> 'picked' then return jsonb_build_object('error', 'Mark the order picked up first.'); end if;
    select id, name, type into pm from payment_methods where company_id = e.company_id and type = 'cash' and coalesce(deleted,false) = false order by sort nulls last limit 1;
    select id into sh from shifts where branch_id = o.branch_id and closed_at is null order by opened_at desc limit 1;
    update orders set driver_status = 'delivered', delivered_at = now(), status = 'closed', closed_at = now(), done_at = now(), updated_at = now(),
      shift_id = coalesce(shift_id, sh),
      payment = case when o.status = 'closed' or coalesce(o.payment->>'method', o.payment->>'methodId', o.payment->>'type', '') <> '' or jsonb_typeof(o.payment->'split') is not null then payment
                     else jsonb_build_object('method', coalesce(pm.name, 'Cash'), 'type', 'cash', 'methodId', pm.id, 'tendered', o.total, 'change', 0, 'by', 'driver', 'driver', e.name) end
      where id = o.id;
  else return jsonb_build_object('error', 'Unknown action.'); end if;
  return jsonb_build_object('ok', true);
end $function$;
