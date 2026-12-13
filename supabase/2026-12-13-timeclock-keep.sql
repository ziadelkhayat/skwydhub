-- Time clock: punches are kept by age (400 days), not by count.
--
-- Before: the time clock log (settings "timeclock") was cut to its newest 2,000 punches on every clock-out, by the
-- POS and team app (skwyd_team_clock, skwyd_team_punch) and the portal's Time Clock page. With 30 staff that is about a
-- month: older punches were deleted for good, and payroll for the month before could come out short.
-- After: every punch from the last 400 days (13 months) is kept, so any pay period in the last year can still be worked
-- out. Only the trimming line of both functions changes. Safe to run twice.

begin;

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
  if best_id is null then return jsonb_build_object('error', 'Your branch has no location yet. Ask your manager to set it in Manage → Branches.'); end if;
  if best_m > 150 + least(coalesce(p_acc, 0), 100) then return jsonb_build_object('error', 'You are ' || round(best_m) || ' m from ' || best_name || '. Clock in at the branch.', 'distance', round(best_m)); end if;
  select data into d from settings where id = 'timeclock' and company_id = e.company_id for update;
  d := coalesce(d, '{}'::jsonb); o := d->'open'->e.id; lg := coalesce(d->'log', '[]'::jsonb);
  if o is not null then
    ent := jsonb_build_object('userId', e.id, 'name', e.name, 'branchId', o->>'branchId', 'deviceId', 'team-app', 'in', o->>'at', 'out', to_jsonb(nowt), 'source', 'app')
      || jsonb_strip_nulls(jsonb_build_object('shiftId', o->'shiftId', 'late', o->'late', 'unscheduled', o->'unscheduled'));
    if o ? 'shiftId' then select * into sh from staff_shifts where id = o->>'shiftId';
      if sh.id is not null then late := round(extract(epoch from ((sh.day + sh.end_time::time + case when sh.end_time::time <= sh.start_time::time then interval '1 day' else interval '0' end) - loc))/60);
        if late > 5 then ent := ent || jsonb_build_object('earlyOut', late); end if; late := null; end if; end if;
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
  if best_id is null then return jsonb_build_object('error', 'Your branch has no location yet. Ask your manager to set it in Manage → Branches.'); end if;
  if best_m > 150 + least(coalesce(p_acc, 0), 100) then return jsonb_build_object('error', 'You were ' || round(best_m) || ' m from ' || best_name || '. Clock in at the branch.', 'distance', round(best_m), 'drop', offl); end if;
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

commit;
