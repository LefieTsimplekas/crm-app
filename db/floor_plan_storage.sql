begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crm-floor-plans', 'crm-floor-plans', false, 12582912, array['application/pdf'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.floor_plan_viewers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.floor_plan_viewers enable row level security;
revoke all on public.floor_plan_viewers from anon, authenticated;
grant select on public.floor_plan_viewers to anon, authenticated;

drop policy if exists "Floor plan viewer membership" on public.floor_plan_viewers;
create policy "Floor plan viewer membership"
on public.floor_plan_viewers for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Approved users may read Hall 13" on storage.objects;
create policy "Approved users may read Hall 13"
on storage.objects for select to authenticated
using (
  bucket_id = 'crm-floor-plans' and name = 'hall-13.pdf'
  and exists (select 1 from public.floor_plan_viewers where user_id = (select auth.uid()))
);

-- This guard also applies if the project has an existing broad storage policy.
drop policy if exists "Floor plan read guard" on storage.objects;
create policy "Floor plan read guard"
on storage.objects as restrictive for select to public
using (
  bucket_id <> 'crm-floor-plans' or (
    name = 'hall-13.pdf' and (select auth.uid()) is not null
    and exists (select 1 from public.floor_plan_viewers where user_id = (select auth.uid()))
  )
);

drop policy if exists "Floor plan insert guard" on storage.objects;
create policy "Floor plan insert guard"
on storage.objects as restrictive for insert to anon, authenticated
with check (bucket_id <> 'crm-floor-plans');

drop policy if exists "Floor plan update guard" on storage.objects;
create policy "Floor plan update guard"
on storage.objects as restrictive for update to anon, authenticated
using (bucket_id <> 'crm-floor-plans') with check (bucket_id <> 'crm-floor-plans');

drop policy if exists "Floor plan delete guard" on storage.objects;
create policy "Floor plan delete guard"
on storage.objects as restrictive for delete to anon, authenticated
using (bucket_id <> 'crm-floor-plans');

commit;
