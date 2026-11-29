begin;

create table if not exists public.floor_plan_managers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.floor_plan_files (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  file_name text not null check (
    char_length(file_name) between 5 and 200
    and file_name ~* '\.pdf$'
    and file_name !~ '[\\/:*?"<>|[:cntrl:]]'
    and file_name = btrim(file_name)
    and file_name !~* '^(con|prn|aux|nul|com[0-9]|lpt[0-9])\.'
    and lower(file_name) <> 'hall 13.pdf'
  ),
  published boolean not null default false,
  synced_at timestamptz
);
create unique index if not exists floor_plan_files_name_unique
on public.floor_plan_files (lower(file_name));

alter table public.floor_plan_managers enable row level security;
alter table public.floor_plan_files enable row level security;
revoke all on public.floor_plan_managers, public.floor_plan_files from anon, authenticated;
grant select on public.floor_plan_managers, public.floor_plan_files to authenticated;
grant select on public.floor_plan_files to service_role;
grant update (synced_at) on public.floor_plan_files to service_role;
grant insert (title, file_name), update (published) on public.floor_plan_files to authenticated;

drop policy if exists "Read own manager flag" on public.floor_plan_managers;
create policy "Read own manager flag" on public.floor_plan_managers
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Read authorized floor plan entries" on public.floor_plan_files;
create policy "Read authorized floor plan entries" on public.floor_plan_files for select to authenticated
using (
  exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid()))
  or (published and synced_at is not null and exists (
    select 1 from public.floor_plan_viewers where user_id = (select auth.uid())
  ))
);

drop policy if exists "Managers add floor plan entries" on public.floor_plan_files;
create policy "Managers add floor plan entries" on public.floor_plan_files for insert to authenticated
with check (
  not published and synced_at is null
  and exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid()))
);

drop policy if exists "Managers publish floor plans" on public.floor_plan_files;
create policy "Managers publish floor plans" on public.floor_plan_files for update to authenticated
using (exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid())))
with check (
  (not published or synced_at is not null)
  and exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid()))
);

-- RLS on the catalog applies here too. An unlisted or unpublished file
-- is readable only by managers. Keep the original Hall 13 access policy.
drop policy if exists "Floor plan read guard" on storage.objects;
create policy "Floor plan read guard"
on storage.objects as restrictive for select to authenticated
using (
  bucket_id <> 'crm-floor-plans' or (
    (name = 'hall-13.pdf' and exists (
      select 1 from public.floor_plan_viewers where user_id = (select auth.uid())
    ))
    or exists (
      select 1 from public.floor_plan_files
      where name = 'catalog/' || id::text || '.pdf' and synced_at is not null
    )
  )
);

drop policy if exists "Floor plan anonymous read guard" on storage.objects;
create policy "Floor plan anonymous read guard"
on storage.objects as restrictive for select to anon
using (bucket_id <> 'crm-floor-plans');

drop policy if exists "Read catalog floor plan objects" on storage.objects;
create policy "Read catalog floor plan objects" on storage.objects for select to authenticated
using (
  bucket_id = 'crm-floor-plans' and exists (
    select 1 from public.floor_plan_files
    where name = 'catalog/' || id::text || '.pdf' and synced_at is not null
  )
);

commit;
