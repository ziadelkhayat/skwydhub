-- Rename slick → skwyd, step 1 of 2 (safe while the live site still calls the old names).
--
-- Every slick_* function that has no skwyd_* version yet gets one: the same definition, with every slick_ name inside it
-- written as skwyd_, and the same EXECUTE rights. The live functions that still called slick_* names (staff_role,
-- skwyd_company, skwyd_company_guard, skwyd_order_void, skwyd_fill_company) now call the skwyd_* ones; the subscription
-- triggers on orders, devices, warehouses and settings and the two sign-up triggers on auth.users run the skwyd_* functions
-- under skwyd names; the nightly invoice job calls skwyd_sub_auto_invoice; the realtime table's key loses its old name.
-- The old slick_* functions stay, unchanged, for app versions still in use; step 2 (2026-12-13-skwyd-names-drop.sql)
-- drops them once the apps call only skwyd_* names.
-- Behaviour doesn't change. Safe to run twice.

begin;

do $$
declare r record; g record; def text; nm text;
begin
  -- 1. skwyd_ copies of the slick_ functions that have none (definitions taken from the live functions)
  for r in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) args, p.proacl
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'slick\_%'
      and not exists (select 1 from pg_proc t where t.pronamespace = p.pronamespace and t.proname = 'skwyd_' || substr(p.proname, 7))
    order by p.proname
  loop
    nm := 'public.skwyd_' || substr(r.proname, 7) || '(' || r.args || ')';
    execute regexp_replace(pg_get_functiondef(r.oid), '\mslick_', 'skwyd_', 'g');
    execute 'revoke all on function ' || nm || ' from public, anon, authenticated';
    for g in select a.grantee from aclexplode(r.proacl) a where a.privilege_type = 'EXECUTE' and a.grantee <> 'postgres'::regrole loop
      execute 'grant execute on function ' || nm || ' to ' || case when g.grantee = 0 then 'public' else g.grantee::regrole::text end;
    end loop;
  end loop;

  -- 2. live functions that still call slick_ names (CREATE OR REPLACE keeps their rights)
  for r in
    select p.oid from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname not like 'slick\_%' and p.prosrc ~ '\mslick_'
  loop
    execute regexp_replace(pg_get_functiondef(r.oid), '\mslick_', 'skwyd_', 'g');
  end loop;
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'skwyd_fill_company' and p.prosrc like '%''Slick: %' loop
    execute replace(pg_get_functiondef(r.oid), '''Slick: ', '''Skwyd: ');
  end loop;

  -- 3. triggers: same timing and table, skwyd names (b_ keeps them in the same order among the table's triggers)
  for r in select t.oid, t.tgname, t.tgrelid::regclass::text tbl, pg_get_triggerdef(t.oid) def from pg_trigger t where not t.tgisinternal and t.tgname ilike '%slick%' loop
    def := regexp_replace(regexp_replace(r.def, '\mslick_', 'skwyd_', 'g'), 'EXECUTE FUNCTION (public\.)?skwyd_', 'EXECUTE FUNCTION public.skwyd_');
    def := regexp_replace(def, '^CREATE TRIGGER b_slick_', 'CREATE TRIGGER b_skwyd_');
    execute 'drop trigger ' || quote_ident(r.tgname) || ' on ' || r.tbl;
    execute def;
  end loop;

  -- 4. the nightly invoice job
  perform cron.alter_job(j.jobid, command := replace(j.command, 'slick_sub_auto_invoice', 'skwyd_sub_auto_invoice'))
    from cron.job j where j.command like '%slick_sub_auto_invoice%';

  -- 5. the realtime table's key still has its old name
  if exists (select 1 from pg_constraint where conname = 'slick_rt_pkey') then
    alter table public.skwyd_rt rename constraint slick_rt_pkey to skwyd_rt_pkey;
  end if;
end $$;

commit;
