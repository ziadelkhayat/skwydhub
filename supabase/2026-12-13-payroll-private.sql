-- Payroll is visible to owners and admins only.
--
-- Before: any staff login, POS tablets included, could read every settings row, so each month's payroll document
-- (payroll_<yyyy-mm>: every employee's hours, bonuses, deductions and net pay) and the payroll settings were readable
-- by cashiers and tablets.
-- After: the payroll_* rows are read by owners and admins only. Everything else in settings stays readable as before
-- (the POS and team app need the other rows, e.g. "timeclock" for drivers clocked in).
-- Only the portal's Payroll page reads these rows, and only owners and admins can save them already. Safe to run twice.

begin;

drop policy if exists "read settings" on public.settings;
create policy "read settings" on public.settings as permissive for select to public
  using (((( select public.staff_role()) = any (array['owner'::text, 'admin'::text]))
          or ((( select public.staff_role()) is not null) and id not like 'payroll\_%')
          or (id ~~ 'online%'::text)));

commit;
