-- Save entries of a settings list (coupons, gift cards, promotions, sales channels) one by one, in one step in the database.
--   skwyd_setting_list_put(id, entries, replace): each entry is found in data->'list' by its "id" and its fields are
--     changed (replace = false) or it is swapped whole (replace = true); an entry not in the list is added at the end.
--     Before, the pages saved the whole list, so an entry saved meanwhile on another screen was lost.
-- Runs with the caller's rights, so the same rules decide who may save what. Safe to run twice.
begin;

create or replace function public.skwyd_setting_list_put(p_id text, p_entries jsonb, p_replace boolean default false) returns void
language plpgsql security invoker set search_path = public as $$
declare cid text := public.skwyd_company(); cur jsonb; lst jsonb; e jsonb; i int; hit boolean;
begin
  if jsonb_typeof(p_entries) = 'object' then p_entries := jsonb_build_array(p_entries); end if;
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) = 0 then raise exception 'Nothing to save'; end if;
  if exists (select 1 from jsonb_array_elements(p_entries) x where jsonb_typeof(x) <> 'object' or coalesce(x->>'id', '') = '') then
    raise exception 'Every entry needs an id'; end if;
  insert into public.settings (id, company_id, data) values (p_id, cid, '{}'::jsonb) on conflict (company_id, id) do nothing;
  select data into cur from public.settings where id = p_id and company_id = cid for update;
  if not found then raise exception 'You can''t change this setting'; end if;
  cur := coalesce(cur, '{}'::jsonb);
  lst := case when jsonb_typeof(cur->'list') = 'array' then cur->'list' else '[]'::jsonb end;
  for e in select x from jsonb_array_elements(p_entries) x loop
    hit := false;
    for i in 0 .. jsonb_array_length(lst) - 1 loop
      if lst->i->>'id' = e->>'id' then
        lst := jsonb_set(lst, array[i::text], case when p_replace or jsonb_typeof(lst->i) <> 'object' then e else (lst->i) || e end);
        hit := true;
      end if;
    end loop;
    if not hit then lst := lst || jsonb_build_array(e); end if;
  end loop;
  update public.settings set data = jsonb_set(cur, '{list}', lst) where id = p_id and company_id = cid;
end $$;
revoke all on function public.skwyd_setting_list_put(text, jsonb, boolean) from public, anon;
grant execute on function public.skwyd_setting_list_put(text, jsonb, boolean) to authenticated;

commit;
