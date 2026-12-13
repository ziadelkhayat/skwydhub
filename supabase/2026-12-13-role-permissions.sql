-- Roles reach the database: a role's back office permissions now let staff save what their pages show.
--
-- Before: the database only knew owner and admin. A staff member whose role has "Manage Settings" or "Access Employee
-- Management" could open Stores, Devices, Delivery Zones, Schedule, Payroll and so on, but every save failed; Payroll
-- and unpublished shifts didn't even load for them.
-- After: skwyd_can(permission) is true for owners and admins, and for staff whose role has that permission.
--   Manage Settings (bo_manage): stores, brands, devices (and their activation codes), taxes, tax groups, payment
--     methods, order sources, charges, delivery zones, and the store, brand and Web Ordering settings.
--   Access Employee Management (bo_staff): shifts (published or not), requests, employees, staff documents, the time
--     clock, payroll and payroll settings, staff document settings; employees' pay and personal details.
--     "Manage Settings" no longer counts as Employee Management (the portal gave it Payroll and pay before).
--   Manage Marketing (bo_marketing): discounts, promotions, loyalty, gift cards and coupons.
--   Business details, roles and sign-in accounts stay owner and admin only (sign-ins: owner only), and only they can
--   change an employee's roles or linked sign-in, so nobody can give themselves more access.
--   The menu and inventory permissions are "Read ..." and stay read-only, as before.
-- Safe to run twice.
begin;

create or replace function public.skwyd_can(p_perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_role(), '') in ('owner', 'admin')
      or (public.staff_role() = 'agent' and exists (
            select 1 from public.staff_users u
            join public.roles r on r.company_id = u.company_id and not coalesce(r.deleted, false)
             and (case when jsonb_typeof(u.role_ids) = 'array' and jsonb_array_length(u.role_ids) > 0 then u.role_ids ? r.id else r.id = u.role_id end)
            where u.user_id = auth.uid() and u.company_id = public.skwyd_company() and not coalesce(u.deleted, false)
              and p_perm = any(r.permissions))) $$;
revoke all on function public.skwyd_can(text) from public;
-- signed-out visitors too: the rules on settings ask it, and for them it is always false
grant execute on function public.skwyd_can(text) to anon, authenticated;

-- which permission may save a settings document
create or replace function public.skwyd_can_setting(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_id in ('timeclock', 'payroll_settings', 'staff_docs_settings') or p_id like 'payroll\_%' then public.skwyd_can('bo_staff')
    when p_id in ('discounts', 'promotions', 'loyalty', 'gift_cards', 'coupons') then public.skwyd_can('bo_marketing')
    when p_id in ('app', 'tags', 'allergens', 'dcharges', 'tables', 'sales_channels') or p_id like 'brand\_%' or p_id like 'online\_%' then public.skwyd_can('bo_manage')
    else coalesce(public.staff_role(), '') in ('owner', 'admin') end $$;
revoke all on function public.skwyd_can_setting(text) from public;
-- signed-out visitors too: the rules on settings ask it, and for them it is always false
grant execute on function public.skwyd_can_setting(text) to anon, authenticated;

-- employees' pay and personal details: Employee Management only (Manage Settings no longer counts)
create or replace function public.skwyd_can_staff() returns boolean
language sql stable security definer set search_path = public as $$ select public.skwyd_can('bo_staff') $$;

-- device activation codes: whoever may manage devices
create or replace function public.skwyd_device_codes() returns table (id text, code text)
language sql stable security definer set search_path = public as $$
  select d.id, d.code from public.devices d
  where public.skwyd_can('bo_manage') and d.company_id = public.skwyd_company() and d.code is not null $$;

-- Manage Settings tables: add, edit, delete
do $$ declare t text; begin
  foreach t in array array['branches', 'brands', 'taxes', 'tax_groups', 'payment_methods', 'order_sources', 'charges', 'delivery_zones'] loop
    execute format('drop policy if exists %I on public.%I', 'add ' || t, t);
    execute format('create policy %I on public.%I as permissive for insert to public with check ((select public.skwyd_can(''bo_manage'')))', 'add ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'edit ' || t, t);
    execute format('create policy %I on public.%I as permissive for update to public using ((select public.skwyd_can(''bo_manage''))) with check ((select public.skwyd_can(''bo_manage'')))', 'edit ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'delete ' || t, t);
    execute format('create policy %I on public.%I as permissive for delete to public using ((select public.skwyd_can(''bo_manage'')))', 'delete ' || t, t);
  end loop;
end $$;
-- devices: a tablet still updates its own row
drop policy if exists "add devices" on public.devices;
create policy "add devices" on public.devices as permissive for insert to public with check ((select public.skwyd_can('bo_manage')));
drop policy if exists "edit devices" on public.devices;
create policy "edit devices" on public.devices as permissive for update to public
  using ((select public.skwyd_can('bo_manage')) or id = (select public.skwyd_device_id()) or auth_uid = (select auth.uid()))
  with check ((select public.skwyd_can('bo_manage')) or id = (select public.skwyd_device_id()) or auth_uid = (select auth.uid()));
drop policy if exists "delete devices" on public.devices;
create policy "delete devices" on public.devices as permissive for delete to public using ((select public.skwyd_can('bo_manage')));

-- Employee Management: shifts, requests, employees, staff documents
drop policy if exists "read staff_shifts" on public.staff_shifts;
create policy "read staff_shifts" on public.staff_shifts as permissive for select to public
  using ((select public.skwyd_can('bo_staff')) or ((select public.staff_role()) is not null and published and not deleted));
do $$ declare t text; begin
  foreach t in array array['staff_shifts', 'staff_users'] loop
    execute format('drop policy if exists %I on public.%I', 'add ' || t, t);
    execute format('create policy %I on public.%I as permissive for insert to public with check ((select public.skwyd_can(''bo_staff'')))', 'add ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'edit ' || t, t);
    execute format('create policy %I on public.%I as permissive for update to public using ((select public.skwyd_can(''bo_staff''))) with check ((select public.skwyd_can(''bo_staff'')))', 'edit ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'delete ' || t, t);
    execute format('create policy %I on public.%I as permissive for delete to public using ((select public.skwyd_can(''bo_staff'')))', 'delete ' || t, t);
  end loop;
end $$;
drop policy if exists "add staff_requests" on public.staff_requests;
create policy "add staff_requests" on public.staff_requests as permissive for insert to public
  with check ((select public.skwyd_can('bo_staff')) or ((select public.staff_role()) is not null and status = 'pending'));
drop policy if exists "edit staff_requests" on public.staff_requests;
create policy "edit staff_requests" on public.staff_requests as permissive for update to public
  using ((select public.skwyd_can('bo_staff'))) with check ((select public.skwyd_can('bo_staff')));
drop policy if exists "delete staff_requests" on public.staff_requests;
create policy "delete staff_requests" on public.staff_requests as permissive for delete to public using ((select public.skwyd_can('bo_staff')));
drop policy if exists "admin all staff_documents" on public.staff_documents;
create policy "admin all staff_documents" on public.staff_documents as permissive for all to public
  using ((select public.skwyd_can('bo_staff'))) with check ((select public.skwyd_can('bo_staff')));

-- only owners and admins change who has which role, which sign-in or app account an employee is, or touch the owner's and
-- admins' own employee rows (their PIN, for one): nobody can give themselves more access
create or replace function public.skwyd_staff_users_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.staff_role(), '') in ('owner', 'admin') or coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '') not in ('anon', 'authenticated') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op <> 'INSERT' and (old.role in ('owner', 'admin')
       or exists (select 1 from public.staff s where s.user_id = old.user_id and s.role in ('owner', 'admin'))) then
    raise exception 'Only the owner or an admin can change the owner''s or an admin''s employee details';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'INSERT' then
    if new.user_id is not null or new.app_uid is not null or new.role_id is not null or coalesce(new.role_ids, '[]'::jsonb) not in ('[]'::jsonb, 'null'::jsonb) or new.role is not null then
      raise exception 'Only the owner or an admin can give an employee a role or a sign-in';
    end if;
  elsif new.user_id is distinct from old.user_id or new.app_uid is distinct from old.app_uid or new.role_id is distinct from old.role_id
        or new.role_ids is distinct from old.role_ids or new.role is distinct from old.role then
    raise exception 'Only the owner or an admin can change an employee''s roles or sign-in';
  end if;
  return new;
end $$;
revoke all on function public.skwyd_staff_users_guard() from public, anon, authenticated;
drop trigger if exists skwyd_staff_users_guard on public.staff_users;
create trigger skwyd_staff_users_guard before insert or update or delete on public.staff_users for each row execute function public.skwyd_staff_users_guard();

-- settings: each document by its permission; payroll readable with Employee Management
drop policy if exists "read settings" on public.settings;
create policy "read settings" on public.settings as permissive for select to public
  using (((select public.staff_role()) is not null and (id !~~ 'payroll\_%' or (select public.skwyd_can('bo_staff')))) or id ~~ 'online%');
drop policy if exists "add settings" on public.settings;
create policy "add settings" on public.settings as permissive for insert to public with check (public.skwyd_can_setting(id));
drop policy if exists "edit settings" on public.settings;
create policy "edit settings" on public.settings as permissive for update to public using (public.skwyd_can_setting(id)) with check (public.skwyd_can_setting(id));
drop policy if exists "delete settings" on public.settings;
create policy "delete settings" on public.settings as permissive for delete to public using (public.skwyd_can_setting(id));

commit;
