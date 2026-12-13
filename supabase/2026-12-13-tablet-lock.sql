-- Step 2 of the staff and device changes: nobody reads PIN hashes or employees' pay and personal details straight from
-- staff_users, nor device activation codes and key hashes straight from devices.
-- Owners, admins and tablets get PIN hashes from skwyd_pins() (2026-12-12-staff-pins.sql); owners, admins and agents
-- with the staff permission get pay and personal details from skwyd_staff_private() (2026-12-13-staff-private.sql);
-- owners and admins get activation codes from skwyd_device_codes() (2026-12-13-device-codes.sql).
-- APPLY ONLY ONCE EVERY TABLET RUNS A POS APP BUILT AFTER 13 DECEMBER 2026 (with the device change): older apps read
-- staff and device rows with "*" and would stop loading them (nobody could sign in with a PIN). Writing (owners and admins) is unchanged. Safe to run again.
-- A column added to staff_users or devices later is readable only once granted: grant select (<column>) on public.<table> to anon, authenticated;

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

revoke select on public.devices from anon, authenticated;
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns where table_schema = 'public' and table_name = 'devices' and column_name not in ('code', 'key_hash');
  execute format('grant select (%s) on public.devices to anon, authenticated', cols);
end $$;

commit;
