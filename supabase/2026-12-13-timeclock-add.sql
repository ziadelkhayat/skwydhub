-- Time clock: add a missed punch by hand.
--
-- skwyd_tc_edit gets op 'add' and a store (p_branch): someone with Employee Management adds a clock-in and clock-out an
-- employee forgot. It's refused if clock-out isn't after clock-in, ends in the future, is longer than 24 hours, is older
-- than the 400 days the clock keeps, overlaps another punch of that employee, or overlaps their open clock-in. The punch
-- is marked source "manual", device "portal", with who added it. clockout / edit / delete work as before.
-- The old 6-argument version is dropped (the portal calls it by name, so the new optional argument changes nothing there).
-- Safe to run twice.
begin;

drop function if exists public.skwyd_tc_edit(text, text, text, text, text, text);
create or replace function public.skwyd_tc_edit(p_op text, p_user text, p_in text, p_new_in text default null, p_new_out text default null, p_by text default null, p_branch text default null)
returns void language plpgsql security definer set search_path = public as $$
declare cid text := public.skwyd_company(); d jsonb; o jsonb; lg jsonb; i int; x jsonb; emp public.staff_users;
        nowz text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if not public.skwyd_can('bo_staff') then raise exception 'Only someone with Employee Management can change the time clock'; end if;
  select data into d from public.settings where id = 'timeclock' and company_id = cid for update;
  d := coalesce(d, '{}'::jsonb); lg := case when jsonb_typeof(d->'log') = 'array' then d->'log' else '[]'::jsonb end;
  if p_op = 'clockout' then
    o := d->'open'->p_user;
    if o is null or o->>'at' is distinct from p_in then raise exception 'This employee isn''t clocked in anymore'; end if;
    x := jsonb_build_object('userId', p_user, 'name', coalesce(o->>'name', (select u.name from public.staff_users u where u.id = p_user and u.company_id = cid)))
         || (o - 'at' - 'name') || jsonb_build_object('in', p_in, 'out', nowz) || case when p_by is not null then jsonb_build_object('editedBy', p_by) else '{}'::jsonb end;
    lg := lg || jsonb_build_array(x);
    lg := coalesce((select jsonb_agg(v order by k) from jsonb_array_elements(lg) with ordinality t(v, k) where not (coalesce(v->>'in', '') ~ '^\d{4}-\d{2}-\d{2}' and left(v->>'in', 10) < to_char(now() at time zone 'UTC' - interval '400 days', 'YYYY-MM-DD'))), '[]'::jsonb);   -- keep 400 days, as the team app does
    d := jsonb_set(d, '{open}', coalesce(d->'open', '{}'::jsonb) - p_user) || jsonb_build_object('log', lg);
  elsif p_op in ('edit', 'delete') then
    select k - 1 into i from jsonb_array_elements(lg) with ordinality t(v, k) where v->>'userId' = p_user and v->>'in' = p_in limit 1;
    if i is null then raise exception 'This clock-in isn''t there anymore'; end if;
    if p_op = 'delete' then lg := lg - i;
    else
      if p_new_in is null or p_new_out is null or p_new_out::timestamptz <= p_new_in::timestamptz then raise exception 'Clock-out must be after clock-in'; end if;
      lg := jsonb_set(lg, array[i::text], (lg->i) || jsonb_build_object('in', p_new_in, 'out', p_new_out) || case when p_by is not null then jsonb_build_object('editedBy', p_by) else '{}'::jsonb end);
    end if;
    d := d || jsonb_build_object('log', lg);
  elsif p_op = 'add' then
    -- a punch the employee forgot: added by hand with its store, marked as added in the portal and by whom
    select * into emp from public.staff_users where id = p_user and company_id = cid;
    if emp.id is null then raise exception 'Employee not found'; end if;
    if p_branch is null or not exists (select 1 from public.branches b where b.id = p_branch and b.company_id = cid) then raise exception 'Choose the store'; end if;
    if p_new_in is null or p_new_out is null or p_new_out::timestamptz <= p_new_in::timestamptz then raise exception 'Clock-out must be after clock-in'; end if;
    if p_new_out::timestamptz > now() then raise exception 'A punch can''t end in the future'; end if;
    if p_new_out::timestamptz - p_new_in::timestamptz > interval '24 hours' then raise exception 'A punch can''t be longer than 24 hours'; end if;
    if p_new_in::timestamptz < now() - interval '400 days' then raise exception 'The time clock keeps 400 days; this is older'; end if;
    if exists (select 1 from jsonb_array_elements(lg) v where v->>'userId' = p_user and v->>'in' is not null and v->>'out' is not null
                and (v->>'in')::timestamptz < p_new_out::timestamptz and (v->>'out')::timestamptz > p_new_in::timestamptz) then
      raise exception 'This overlaps another punch of this employee'; end if;
    o := d->'open'->p_user;
    if o is not null and (o->>'at')::timestamptz < p_new_out::timestamptz then raise exception 'This employee is clocked in since before this punch ends'; end if;
    x := jsonb_build_object('userId', p_user, 'name', emp.name, 'branchId', p_branch, 'deviceId', 'portal', 'in', p_new_in, 'out', p_new_out, 'source', 'manual')
         || case when p_by is not null then jsonb_build_object('addedBy', p_by) else '{}'::jsonb end;
    lg := lg || jsonb_build_array(x);
    d := d || jsonb_build_object('log', lg);
  else raise exception 'Unknown time clock change';
  end if;
  insert into public.settings (id, company_id, data) values ('timeclock', cid, d)
    on conflict (company_id, id) do update set data = excluded.data;
end $$;
revoke all on function public.skwyd_tc_edit(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.skwyd_tc_edit(text, text, text, text, text, text, text) to authenticated;

commit;
