begin;

alter table public.floor_plan_files add column if not exists archived_at timestamptz;
grant update (archived_at) on public.floor_plan_files to authenticated;

drop policy if exists "Read authorized floor plan entries" on public.floor_plan_files;
create policy "Read authorized floor plan entries" on public.floor_plan_files for select to authenticated
using (
  exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid()))
  or (archived_at is null and published and synced_at is not null and exists (
    select 1 from public.floor_plan_viewers where user_id = (select auth.uid())
  ))
);

drop policy if exists "Managers publish floor plans" on public.floor_plan_files;
create policy "Managers publish floor plans" on public.floor_plan_files for update to authenticated
using (exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid())))
with check (
  (not published or (archived_at is null and synced_at is not null))
  and exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid()))
);

create table if not exists public.floor_plan_hall13 (
  id smallint primary key check (id = 1),
  state text not null check (state in ('visible', 'hidden', 'archived'))
);
insert into public.floor_plan_hall13 (id, state) values (1, 'visible') on conflict do nothing;
alter table public.floor_plan_hall13 enable row level security;
revoke all on public.floor_plan_hall13 from anon, authenticated;
grant select, update (state) on public.floor_plan_hall13 to authenticated;

drop policy if exists "Read Hall 13 status" on public.floor_plan_hall13;
create policy "Read Hall 13 status" on public.floor_plan_hall13 for select to authenticated
using (
  exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid()))
  or (state = 'visible' and exists (select 1 from public.floor_plan_viewers where user_id = (select auth.uid())))
);

drop policy if exists "Managers update Hall 13 status" on public.floor_plan_hall13;
create policy "Managers update Hall 13 status" on public.floor_plan_hall13 for update to authenticated
using (exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid())))
with check (exists (select 1 from public.floor_plan_managers where user_id = (select auth.uid())));

drop policy if exists "Approved users may read Hall 13" on storage.objects;
create policy "Approved users may read Hall 13" on storage.objects for select to authenticated
using (
  bucket_id = 'crm-floor-plans' and name = 'hall-13.pdf'
  and exists (select 1 from public.floor_plan_viewers where user_id = (select auth.uid()))
  and exists (select 1 from public.floor_plan_hall13 where id = 1 and state <> 'archived')
);

drop policy if exists "Floor plan read guard" on storage.objects;
create policy "Floor plan read guard" on storage.objects as restrictive for select to authenticated
using (
  bucket_id <> 'crm-floor-plans' or (
    (name = 'hall-13.pdf'
      and exists (select 1 from public.floor_plan_viewers where user_id = (select auth.uid()))
      and exists (select 1 from public.floor_plan_hall13 where id = 1 and state <> 'archived'))
    or exists (
      select 1 from public.floor_plan_files
      where name = 'catalog/' || id::text || '.pdf' and synced_at is not null and archived_at is null
    )
  )
);

drop policy if exists "Read catalog floor plan objects" on storage.objects;
create policy "Read catalog floor plan objects" on storage.objects for select to authenticated
using (
  bucket_id = 'crm-floor-plans' and exists (
    select 1 from public.floor_plan_files
    where name = 'catalog/' || id::text || '.pdf' and synced_at is not null and archived_at is null
  )
);

commit;
