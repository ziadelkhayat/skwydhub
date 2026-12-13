-- Staff rows, step 2 of 2: nobody reads PIN hashes or employees' pay and personal details straight from staff_users.
-- Owners, admins and tablets get PIN hashes from skwyd_pins() (2026-12-12-staff-pins.sql); owners, admins and agents
-- with the staff permission get pay and personal details from skwyd_staff_private() (2026-12-13-staff-private.sql).
-- APPLY ONLY ONCE EVERY TABLET RUNS THE NEW POS APP: older apps read staff rows with "*" and would stop loading staff
-- (nobody could sign in with a PIN). Writing (owners and admins) is unchanged. Safe to run again.
-- A column added to staff_users later is readable only once granted: grant select (<column>) on public.staff_users to anon, authenticated;

begin;

revoke select on public.staff_users from anon, authenticated;
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns where table_schema = 'public' and table_name = 'staff_users'
     and column_name not in ('pin_hash', 'hire_date', 'birth_date', 'employment_type', 'pay_type', 'pay_rate', 'leave_days',
                             'onboarding', 'social_security', 'emergency_name', 'emergency_phone', 'notes');
  execute format('grant select (%s) on public.staff_users to anon, authenticated', cols);
end $$;

commit;
