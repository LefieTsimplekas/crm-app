begin;

grant update (title, url) on public.team_files to authenticated;

drop policy if exists team_files_editor_update on public.team_files;
create policy team_files_editor_update on public.team_files for update to authenticated
using ((select public.crm_can_edit()))
with check ((select public.crm_can_edit()));

commit;
