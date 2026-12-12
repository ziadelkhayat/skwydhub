-- Staff PIN hashes, step 2 of 2: nobody reads staff_users.pin_hash directly any more; owners, admins and tablets get
-- the hashes from skwyd_pins() (step 1, 2026-12-12-staff-pins.sql).
-- APPLY ONLY ONCE EVERY TABLET RUNS THE NEW POS APP: older apps read staff rows with "*" and would stop loading staff
-- (nobody could sign in with a PIN). Writing a PIN (owners and admins) is unchanged. Safe to run again.

begin;

revoke select on public.staff_users from anon, authenticated;
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns where table_schema = 'public' and table_name = 'staff_users' and column_name <> 'pin_hash';
  execute format('grant select (%s) on public.staff_users to anon, authenticated', cols);
end $$;

commit;
