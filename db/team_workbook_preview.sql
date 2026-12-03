begin;

alter table public.team_files add column if not exists preview_object text
  check (preview_object = 'interest-forms.xlsx');

update public.team_files
set preview_object = 'interest-forms.xlsx'
where title = 'Φόρμες ενδιαφέροντος';

revoke insert on public.team_files from authenticated;
grant insert (title, url) on public.team_files to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'crm-team-workbooks', 'crm-team-workbooks', false, 6291456,
  array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
)
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists team_workbook_read on storage.objects;
create policy team_workbook_read on storage.objects for select to authenticated
using (bucket_id = 'crm-team-workbooks' and name = 'interest-forms.xlsx');

drop policy if exists team_workbook_anonymous_guard on storage.objects;
create policy team_workbook_anonymous_guard on storage.objects as restrictive for select to anon
using (bucket_id <> 'crm-team-workbooks');

drop policy if exists team_workbook_insert_guard on storage.objects;
create policy team_workbook_insert_guard on storage.objects as restrictive for insert to anon, authenticated
with check (bucket_id <> 'crm-team-workbooks');

drop policy if exists team_workbook_update_guard on storage.objects;
create policy team_workbook_update_guard on storage.objects as restrictive for update to anon, authenticated
using (bucket_id <> 'crm-team-workbooks') with check (bucket_id <> 'crm-team-workbooks');

drop policy if exists team_workbook_delete_guard on storage.objects;
create policy team_workbook_delete_guard on storage.objects as restrictive for delete to anon, authenticated
using (bucket_id <> 'crm-team-workbooks');

commit;
