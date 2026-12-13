-- Saves that can't lose someone else's change.
--
-- Before: the portal saved a settings document by reading it, changing it in the browser and writing all of it back.
-- Anything saved in between was lost without a word: a staff member clocking in or out on the team app or a POS
-- tablet while a manager edited the Time Clock, two managers adjusting different employees' payroll, two people
-- tagging orders.
-- After: each of these is one step in the database, done on the stored document:
--   skwyd_setting_merge(id, patch): the patch's keys replace those keys (what the portal's settings saves do);
--   skwyd_setting_set(id, path, value): one entry deep inside a document (a payroll line, an order's tags), or its
--     removal when value is null;
--   skwyd_tc_edit(op, user, in, ...): clock someone out, change or delete one punch, with the document locked the way
--     the team app's clock-in is. Needs Employee Management (2026-12-13-role-permissions.sql).
-- The settings functions run with the caller's rights, so the same rules decide who may save what.
-- Safe to run twice.
begin;

create or replace function public.skwyd_setting_merge(p_id text, p_patch jsonb) returns void
language sql security invoker set search_path = public as $$
  insert into public.settings (id, company_id, data) values (p_id, public.skwyd_company(), coalesce(p_patch, '{}'::jsonb))
  on conflict (company_id, id) do update set data = public.settings.data || excluded.data $$;
revoke all on function public.skwyd_setting_merge(text, jsonb) from public, anon;
grant execute on function public.skwyd_setting_merge(text, jsonb) to authenticated;

create or replace function public.skwyd_setting_set(p_id text, p_path text[], p_value jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare cid text := public.skwyd_company(); cur jsonb; k int; n int := coalesce(array_length(p_path, 1), 0);
begin
  if n = 0 then raise exception 'Nothing to change'; end if;
  insert into public.settings (id, company_id, data) values (p_id, cid, '{}'::jsonb) on conflict (company_id, id) do nothing;
  select data into cur from public.settings where id = p_id and company_id = cid for update;
  if not found then raise exception 'You can''t change this setting'; end if;
  cur := coalesce(cur, '{}'::jsonb);
  for k in 1 .. n - 1 loop   -- missing levels become objects
    if jsonb_typeof(cur #> p_path[1:k]) is distinct from 'object' then cur := jsonb_set(cur, p_path[1:k], '{}'::jsonb); end if;
  end loop;
  cur := case when p_value is null or p_value = 'null'::jsonb then cur #- p_path else jsonb_set(cur, p_path, p_value) end;
  update public.settings set data = cur where id = p_id and company_id = cid;
end $$;
revoke all on function public.skwyd_setting_set(text, text[], jsonb) from public, anon;
grant execute on function public.skwyd_setting_set(text, text[], jsonb) to authenticated;

-- the Time Clock page: clock someone out now ('clockout'), change a punch's times ('edit') or delete it ('delete');
-- a punch is found by who and when it clocked in
create or replace function public.skwyd_tc_edit(p_op text, p_user text, p_in text, p_new_in text default null, p_new_out text default null, p_by text default null)
returns void language plpgsql security definer set search_path = public as $$
declare cid text := public.skwyd_company(); d jsonb; o jsonb; lg jsonb; i int; x jsonb;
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
  else raise exception 'Unknown time clock change';
  end if;
  insert into public.settings (id, company_id, data) values ('timeclock', cid, d)
    on conflict (company_id, id) do update set data = excluded.data;
end $$;
revoke all on function public.skwyd_tc_edit(text, text, text, text, text, text) from public, anon;
grant execute on function public.skwyd_tc_edit(text, text, text, text, text, text) to authenticated;

commit;
