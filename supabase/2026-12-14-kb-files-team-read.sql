-- Knowledge Base files in the team app: the read rule compared the staff member's name, not the file's path, with the
-- company (inside the subquery "name" meant staff_users.name), so no team app user could open a file. It now checks the
-- file's own folder: a signed-in team app user reads the files of their own company. Safe to run twice.
begin;
drop policy if exists "app users read kb files" on storage.objects;
create policy "app users read kb files" on storage.objects for select to authenticated using (
  bucket_id = 'kb' and exists (select 1 from public.staff_users u
    where u.app_uid = auth.uid() and coalesce(u.deleted, false) = false and (storage.foldername(storage.objects.name))[1] = u.company_id));
commit;
