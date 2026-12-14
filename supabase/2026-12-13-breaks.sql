-- Breaks on the time clock.
--
-- While clocked in, an employee taps Start Break / End Break in the Team app (skwyd_team_break; no location check, and a
-- phone without internet keeps the tap and sends it later in order, as punches). The breaks are kept on the open clock-in
-- (open[user].breaks = [{ start, end }]) and copied to the punch at clock-out (log[].breaks); a break still open ends at
-- the clock-out, whether the employee clocks out in the app or a manager does it in the portal. Payroll takes unpaid
-- breaks off (Payroll Settings → Breaks are paid), the portal's timesheet shows them.
-- skwyd_team_clock, skwyd_team_punch and skwyd_tc_edit are the live ones with only that line added. Safe to run twice.
begin;

-- the breaks of an open clock-in, a break still open ending at p_end: {"breaks": [...]}, or {} without breaks
create or replace function public.skwyd_tc_breaks(o jsonb, p_end timestamptz)
returns jsonb language sql stable set search_path = public as $$
  select case when jsonb_typeof(o->'breaks') = 'array' and jsonb_array_length(o->'breaks') > 0 then jsonb_build_object('breaks',
    (select jsonb_agg(case when coalesce(b->>'end', '') = '' then b || jsonb_build_object('end', to_jsonb(greatest(p_end, (b->>'start')::timestamptz))) else b end order by i)
       from jsonb_array_elements(o->'breaks') with ordinality t(b, i) where coalesce(b->>'start', '') <> ''))
  else '{}'::jsonb end;
$$;
revoke all on function public.skwyd_tc_breaks(jsonb, timestamptz) from public, anon, authenticated;

-- start (p_start true) or end a break on the employee's open clock-in; p_at: when it was tapped (a phone offline sends it later)
create or replace function public.skwyd_team_break(p_start boolean, p_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e staff_users; d jsonb; o jsonb; bs jsonb; lastb jsonb; n int; nowt timestamptz;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  nowt := coalesce(p_at, now());
  if nowt > now() + interval '2 minutes' then nowt := now(); end if;   -- a phone clock that runs ahead
  if nowt < now() - interval '48 hours' then return jsonb_build_object('error', 'This break is more than 2 days old. Ask your manager.', 'drop', true); end if;
  select data into d from settings where id = 'timeclock' and company_id = e.company_id for update;
  o := d->'open'->e.id;
  if o is null then return jsonb_build_object('error', 'Clock in first.', 'drop', true); end if;
  bs := case when jsonb_typeof(o->'breaks') = 'array' then o->'breaks' else '[]'::jsonb end; n := jsonb_array_length(bs);
  lastb := case when n > 0 then bs->(n - 1) end;
  if nowt < (o->>'at')::timestamptz then nowt := (o->>'at')::timestamptz; end if;
  if p_start then
    if lastb is not null and coalesce(lastb->>'end', '') = '' then return jsonb_build_object('ok', true, 'onBreak', true, 'same', true); end if;   -- sent twice
    if lastb is not null and nowt < (lastb->>'end')::timestamptz then nowt := (lastb->>'end')::timestamptz; end if;
    bs := bs || jsonb_build_array(jsonb_build_object('start', to_jsonb(nowt)));
  else
    if lastb is null or coalesce(lastb->>'end', '') <> '' then return jsonb_build_object('ok', true, 'onBreak', false, 'same', true); end if;
    bs := jsonb_set(bs, array[(n - 1)::text], lastb || jsonb_build_object('end', to_jsonb(greatest(nowt, (lastb->>'start')::timestamptz))));
  end if;
  d := jsonb_set(d, array['open', e.id], o || jsonb_build_object('breaks', bs));
  update settings set data = d, updated_at = now() where id = 'timeclock' and company_id = e.company_id;
  return jsonb_build_object('ok', true, 'onBreak', p_start);
end $$;
revoke all on function public.skwyd_team_break(boolean, timestamptz) from public, anon;
grant execute on function public.skwyd_team_break(boolean, timestamptz) to authenticated;

CREATE OR REPLACE FUNCTION public.skwyd_team_clock(p_lat double precision, p_lng double precision, p_acc double precision DEFAULT NULL::double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users; d jsonb; o jsonb; br record; best_id text; best_name text; best_m double precision; m double precision;
  sh staff_shifts; late int; n jsonb; ent jsonb; nowt timestamptz := now(); loc timestamp := now() at time zone 'Asia/Beirut'; lg jsonb;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  if p_lat is null or p_lng is null then return jsonb_build_object('error', 'Turn on location to clock in.'); end if;
  for br in select b.id, b.name, b.lat, b.lng from branches b where b.company_id = e.company_id and b.active is not false and b.lat is not null and b.lng is not null
      and (coalesce(cardinality(e.branch_ids),0) = 0 or b.id = any(e.branch_ids)) loop
    m := 6371000 * 2 * asin(sqrt(power(sin(radians(br.lat - p_lat)/2),2) + cos(radians(p_lat)) * cos(radians(br.lat)) * power(sin(radians(br.lng - p_lng)/2),2)));
    if best_m is null or m < best_m then best_m := m; best_id := br.id; best_name := br.name; end if;
  end loop;
  if best_id is null then return jsonb_build_object('error', 'Your store has no location yet. Ask your manager to set it in Manage → Stores.'); end if;
  if best_m > 150 + least(coalesce(p_acc, 0), 100) then return jsonb_build_object('error', 'You are ' || round(best_m) || ' m from ' || best_name || '. Clock in at the store.', 'distance', round(best_m)); end if;
  select data into d from settings where id = 'timeclock' and company_id = e.company_id for update;
  d := coalesce(d, '{}'::jsonb); o := d->'open'->e.id; lg := coalesce(d->'log', '[]'::jsonb);
  if o is not null then
    ent := jsonb_build_object('userId', e.id, 'name', e.name, 'branchId', o->>'branchId', 'deviceId', 'team-app', 'in', o->>'at', 'out', to_jsonb(nowt), 'source', 'app')
      || jsonb_strip_nulls(jsonb_build_object('shiftId', o->'shiftId', 'late', o->'late', 'unscheduled', o->'unscheduled'));
    if o ? 'shiftId' then select * into sh from staff_shifts where id = o->>'shiftId';
      if sh.id is not null then late := round(extract(epoch from ((sh.day + sh.end_time::time + case when sh.end_time::time <= sh.start_time::time then interval '1 day' else interval '0' end) - loc))/60);
        if late > 5 then ent := ent || jsonb_build_object('earlyOut', late); end if; late := null; end if; end if;
    ent := ent || skwyd_tc_breaks(o, nowt);   -- the breaks taken, one still open ends now
    lg := lg || jsonb_build_array(ent);
    lg := coalesce((select jsonb_agg(v order by i) from jsonb_array_elements(lg) with ordinality t(v, i) where not (coalesce(v->>'in', '') ~ '^\d{4}-\d{2}-\d{2}' and left(v->>'in', 10) < to_char(now() at time zone 'UTC' - interval '400 days', 'YYYY-MM-DD'))), '[]'::jsonb);   -- keep 400 days (13 months) of punches, so every pay period can still be worked out
    d := jsonb_set(d, '{open}', coalesce(d->'open','{}'::jsonb) - e.id) || jsonb_build_object('log', lg);
  else
    n := jsonb_build_object('at', to_jsonb(nowt), 'branchId', best_id, 'deviceId', 'team-app', 'name', e.name, 'source', 'app');
    select * into sh from staff_shifts s where s.employee_id = e.id and s.published and coalesce(s.deleted,false) = false
      and s.day between (loc::date - 1) and (loc::date + 1)
      and loc between (s.day + s.start_time::time - interval '3 hours') and (s.day + s.end_time::time + case when s.end_time::time <= s.start_time::time then interval '1 day' else interval '0' end)
      order by (s.branch_id = best_id) desc, s.day, s.start_time limit 1;
    if sh.id is not null then n := n || jsonb_build_object('shiftId', sh.id);
      late := round(extract(epoch from (loc - (sh.day + sh.start_time::time)))/60);
      if late > 5 then n := n || jsonb_build_object('late', late); else late := null; end if;
    else n := n || jsonb_build_object('unscheduled', true); end if;
    d := jsonb_set(d, '{open}', coalesce(d->'open','{}'::jsonb) || jsonb_build_object(e.id, n));
  end if;
  insert into settings (id, company_id, data) values ('timeclock', e.company_id, d)
    on conflict (company_id, id) do update set data = excluded.data, updated_at = now();
  return jsonb_build_object('ok', true, 'clockedIn', o is null, 'branch', best_name, 'late', late);
end $function$;

CREATE OR REPLACE FUNCTION public.skwyd_team_punch(p_lat double precision, p_lng double precision, p_acc double precision, p_at timestamp with time zone, p_in boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e staff_users; d jsonb; o jsonb; br record; best_id text; best_name text; best_m double precision; m double precision;
  sh staff_shifts; late int; n jsonb; ent jsonb; nowt timestamptz; loc timestamp; lg jsonb; offl boolean;
begin
  e := skwyd_team_emp(); if e.id is null then return jsonb_build_object('error', 'Sign in again.'); end if;
  if p_lat is null or p_lng is null then return jsonb_build_object('error', 'Turn on location to clock in.'); end if;
  nowt := coalesce(p_at, now());
  if nowt > now() + interval '2 minutes' then nowt := now(); end if;                       -- a phone clock that runs ahead
  if nowt < now() - interval '48 hours' then return jsonb_build_object('error', 'This punch is more than 2 days old. Ask your manager to add it.', 'drop', true); end if;
  offl := now() - nowt > interval '2 minutes';
  loc := nowt at time zone 'Asia/Beirut';
  for br in select b.id, b.name, b.lat, b.lng from branches b where b.company_id = e.company_id and b.active is not false and b.lat is not null and b.lng is not null
      and (coalesce(cardinality(e.branch_ids),0) = 0 or b.id = any(e.branch_ids)) loop
    m := 6371000 * 2 * asin(sqrt(power(sin(radians(br.lat - p_lat)/2),2) + cos(radians(p_lat)) * cos(radians(br.lat)) * power(sin(radians(br.lng - p_lng)/2),2)));
    if best_m is null or m < best_m then best_m := m; best_id := br.id; best_name := br.name; end if;
  end loop;
  if best_id is null then return jsonb_build_object('error', 'Your store has no location yet. Ask your manager to set it in Manage → Stores.'); end if;
  if best_m > 150 + least(coalesce(p_acc, 0), 100) then return jsonb_build_object('error', 'You were ' || round(best_m) || ' m from ' || best_name || '. Clock in at the store.', 'distance', round(best_m), 'drop', offl); end if;
  select data into d from settings where id = 'timeclock' and company_id = e.company_id for update;
  d := coalesce(d, '{}'::jsonb); o := d->'open'->e.id; lg := coalesce(d->'log', '[]'::jsonb);
  if p_in is not null and p_in = (o is not null) then   -- already in that state (sent twice): nothing to do
    return jsonb_build_object('ok', true, 'clockedIn', o is not null, 'branch', best_name, 'same', true); end if;
  if o is not null then
    if nowt < (o->>'at')::timestamptz then nowt := (o->>'at')::timestamptz + interval '1 minute'; end if;
    ent := jsonb_build_object('userId', e.id, 'name', e.name, 'branchId', o->>'branchId', 'deviceId', 'team-app', 'in', o->>'at', 'out', to_jsonb(nowt), 'source', 'app')
      || jsonb_strip_nulls(jsonb_build_object('shiftId', o->'shiftId', 'late', o->'late', 'unscheduled', o->'unscheduled', 'offline', case when offl or (o->>'offline')::boolean then true end));
    if o ? 'shiftId' then select * into sh from staff_shifts where id = o->>'shiftId';
      if sh.id is not null then late := round(extract(epoch from ((sh.day + sh.end_time::time + case when sh.end_time::time <= sh.start_time::time then interval '1 day' else interval '0' end) - loc))/60);
        if late > 5 then ent := ent || jsonb_build_object('earlyOut', late); end if; late := null; end if; end if;
    ent := ent || skwyd_tc_breaks(o, nowt);   -- the breaks taken, one still open ends at the clock-out
    lg := lg || jsonb_build_array(ent);
    lg := coalesce((select jsonb_agg(v order by i) from jsonb_array_elements(lg) with ordinality t(v, i) where not (coalesce(v->>'in', '') ~ '^\d{4}-\d{2}-\d{2}' and left(v->>'in', 10) < to_char(now() at time zone 'UTC' - interval '400 days', 'YYYY-MM-DD'))), '[]'::jsonb);   -- keep 400 days (13 months) of punches, so every pay period can still be worked out
    d := jsonb_set(d, '{open}', coalesce(d->'open','{}'::jsonb) - e.id) || jsonb_build_object('log', lg);
  else
    n := jsonb_build_object('at', to_jsonb(nowt), 'branchId', best_id, 'deviceId', 'team-app', 'name', e.name, 'source', 'app') || case when offl then jsonb_build_object('offline', true) else '{}'::jsonb end;
    select * into sh from staff_shifts s where s.employee_id = e.id and s.published and coalesce(s.deleted,false) = false
      and s.day between (loc::date - 1) and (loc::date + 1)
      and loc between (s.day + s.start_time::time - interval '3 hours') and (s.day + s.end_time::time + case when s.end_time::time <= s.start_time::time then interval '1 day' else interval '0' end)
      order by (s.branch_id = best_id) desc, s.day, s.start_time limit 1;
    if sh.id is not null then n := n || jsonb_build_object('shiftId', sh.id);
      late := round(extract(epoch from (loc - (sh.day + sh.start_time::time)))/60);
      if late > 5 then n := n || jsonb_build_object('late', late); else late := null; end if;
    else n := n || jsonb_build_object('unscheduled', true); end if;
    d := jsonb_set(d, '{open}', coalesce(d->'open','{}'::jsonb) || jsonb_build_object(e.id, n));
  end if;
  insert into settings (id, company_id, data) values ('timeclock', e.company_id, d)
    on conflict (company_id, id) do update set data = excluded.data, updated_at = now();
  return jsonb_build_object('ok', true, 'clockedIn', o is null, 'branch', best_name, 'late', late);
end $function$;

CREATE OR REPLACE FUNCTION public.skwyd_tc_edit(p_op text, p_user text, p_in text, p_new_in text DEFAULT NULL::text, p_new_out text DEFAULT NULL::text, p_by text DEFAULT NULL::text, p_branch text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    x := (x - 'breaks') || skwyd_tc_breaks(o, nowz::timestamptz);   -- a break still open ends at the clock-out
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
end $function$;

commit;
