begin;

create table if not exists public.team_files (
  title text primary key check (length(btrim(title)) between 1 and 150),
  url text not null check (url like 'https://%' and length(url) <= 4000)
);

alter table public.team_files enable row level security;
revoke all on public.team_files from public, anon, authenticated;
grant select, insert (title, url) on public.team_files to authenticated;

drop policy if exists team_files_read on public.team_files;
create policy team_files_read on public.team_files for select to authenticated using (true);

drop policy if exists team_files_editor_insert on public.team_files;
create policy team_files_editor_insert on public.team_files for insert to authenticated
with check ((select public.crm_can_edit()));

commit;
