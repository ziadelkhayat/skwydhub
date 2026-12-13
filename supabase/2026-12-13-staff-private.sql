-- Employees' pay and personal details, step 1 of 2. Today anyone signed in to the back office (call-center agents
-- included) can read every employee's pay rate, birth date, emergency contact, notes, … Only owners, admins and agents
-- whose role has the staff permission (Employees, Payroll, …) need them.
--   * skwyd_can_staff(): owner, admin, or an agent with bo_staff / bo_manage (the back office's own rule)
--   * skwyd_staff_private(): those details for the caller's business, to those people only
-- The back office now reads staff rows without them and gets them from skwyd_staff_private().
-- Step 2 (2026-12-13-tablet-lock.sql) stops reading them (and pin_hash) directly; apply it once every tablet runs the new
-- POS app. Safe to run again.

begin;

create or replace function public.skwyd_can_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_role(), '') in ('owner', 'admin')
      or (public.staff_role() = 'agent' and exists (
            select 1 from public.staff_users u
            join public.roles r on r.company_id = u.company_id and not coalesce(r.deleted, false)
             and (case when jsonb_typeof(u.role_ids) = 'array' and jsonb_array_length(u.role_ids) > 0 then u.role_ids ? r.id else r.id = u.role_id end)
            where u.user_id = auth.uid() and u.company_id = public.skwyd_company() and not coalesce(u.deleted, false)
              and r.permissions && array['bo_staff', 'bo_manage'])) $$;
revoke all on function public.skwyd_can_staff() from public, anon;   -- Supabase grants new functions to anon by default
grant execute on function public.skwyd_can_staff() to authenticated;

create or replace function public.skwyd_staff_private()
returns table (id text, hire_date date, birth_date date, employment_type text, pay_type text, pay_rate numeric, leave_days numeric,
               onboarding jsonb, social_security boolean, emergency_name text, emergency_phone text, notes text)
language sql stable security definer set search_path = public as $$
  select u.id, u.hire_date, u.birth_date, u.employment_type, u.pay_type, u.pay_rate, u.leave_days,
         u.onboarding, u.social_security, u.emergency_name, u.emergency_phone, u.notes
  from public.staff_users u
  where public.skwyd_can_staff() and u.company_id = public.skwyd_company() $$;
revoke all on function public.skwyd_staff_private() from public, anon;   -- Supabase grants new functions to anon by default
grant execute on function public.skwyd_staff_private() to authenticated;

commit;
