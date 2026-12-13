-- Fixes device activation, broken since 2026-12-10-security-fixes.sql: the function's variable "who" had the same name as the
-- skwyd_act_fails column "who", so every call failed with 'column reference "who" is ambiguous' (HTTP 400) before the code was checked.
-- The variable is now v_who and the table's columns are qualified. Same behaviour otherwise.
do $$ declare f text; begin
  foreach f in array array['skwyd', 'slick'] loop
    execute format($f$
create or replace function public.%1$s_activate_device_key(p_code text) returns json
language plpgsql security definer set search_path = public as $b$
declare d record; k text; hs jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
        v_who text := coalesce(hs->>'cf-connecting-ip', split_part(hs->>'x-forwarded-for', ',', 1), auth.uid()::text, '?');
begin
  if (select count(*) from public.skwyd_act_fails a where a.at > now() - interval '10 minutes' and a.who = v_who) >= 20
     or (select count(*) from public.skwyd_act_fails a where a.at > now() - interval '10 minutes') >= 500 then
    return json_build_object('error', 'wait');                    -- too many wrong codes: slow down guessing
  end if;
  if coalesce(p_code, '') !~ '^[0-9]{6}$' then d := null; else
    select * into d from public.devices where code = p_code and coalesce(deleted, false) = false and activated_at is null order by created_at desc limit 1;
  end if;
  if d.id is null then
    if exists (select 1 from public.devices where code = p_code and coalesce(deleted, false) = false) then return json_build_object('error', 'used'); end if;
    insert into public.skwyd_act_fails (who) values (v_who);
    delete from public.skwyd_act_fails a where a.at < now() - interval '1 day';
    return json_build_object('error', 'invalid');
  end if;
  k := encode(extensions.gen_random_bytes(32), 'hex');
  begin
    update public.devices set activated_at = now(), last_seen = now(), key_hash = encode(extensions.digest(k, 'sha256'), 'hex') where id = d.id;
  exception when others then
    return json_build_object('error', 'plan', 'message', sqlerrm);
  end;
  return json_build_object('id', d.id, 'key', k, 'topic', (select topic from public.%1$s_rt where id = 1));
end $b$;$f$, f);
  end loop;
end $$;
