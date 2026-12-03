begin;

-- A row opts an existing account into read-only access. Only SQL administrators manage these rows.
create table if not exists public.crm_readers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tabs text[] not null default array['tracking', 'companies', 'summary'],
  constraint crm_reader_tabs check (
    cardinality(tabs) > 0
    and tabs <@ array['tracking', 'companies', 'history', 'summary', 'report', 'floor-plans', 'help']
  )
);

alter table public.crm_readers enable row level security;
revoke all on public.crm_readers from public, anon, authenticated;
grant select on public.crm_readers to authenticated;

drop policy if exists crm_read_own_access on public.crm_readers;
create policy crm_read_own_access on public.crm_readers for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.crm_can_edit()
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select auth.uid() is not null and not exists (
    select 1 from public.crm_readers where user_id = auth.uid()
  );
$$;

revoke all on function public.crm_can_edit() from public, anon;
grant execute on function public.crm_can_edit() to authenticated;

-- Restrictive policies also apply when an existing permissive policy allows the operation.
do $$
declare
  target text;
begin
  foreach target in array array['companies', 'leads', 'actions', 'contacts', 'lists',
                                'floor_plan_files', 'floor_plan_hall13'] loop
    if to_regclass(format('public.%I', target)) is null then continue; end if;
    execute format('drop policy if exists crm_editor_insert on public.%I', target);
    execute format('drop policy if exists crm_editor_update on public.%I', target);
    execute format('drop policy if exists crm_editor_delete on public.%I', target);
    execute format('create policy crm_editor_insert on public.%I as restrictive for insert to authenticated
                    with check ((select public.crm_can_edit()))', target);
    execute format('create policy crm_editor_update on public.%I as restrictive for update to authenticated
                    using ((select public.crm_can_edit())) with check ((select public.crm_can_edit()))', target);
    execute format('create policy crm_editor_delete on public.%I as restrictive for delete to authenticated
                    using ((select public.crm_can_edit()))', target);
  end loop;

  -- Readers retain ordinary floor-plan viewer access, never manager access.
  if to_regclass('public.floor_plan_managers') is not null then
    drop policy if exists crm_editor_manager on public.floor_plan_managers;
    create policy crm_editor_manager on public.floor_plan_managers as restrictive for select to authenticated
    using ((select public.crm_can_edit()));
  end if;

  foreach target in array array['floor_plan_files', 'floor_plan_hall13'] loop
    if to_regclass(format('public.%I', target)) is null then continue; end if;
    execute format('drop policy if exists crm_floor_plan_tab on public.%I', target);
    execute format('create policy crm_floor_plan_tab on public.%I as restrictive for select to authenticated
                    using ((select coalesce((select %L = any(tabs) from public.crm_readers
                      where user_id = auth.uid()), true)))', target, 'floor-plans');
  end loop;

  if to_regclass('storage.objects') is not null then
    drop policy if exists crm_floor_plan_tab on storage.objects;
    create policy crm_floor_plan_tab on storage.objects as restrictive for select to authenticated
    using (bucket_id <> 'crm-floor-plans' or (select coalesce((
      select 'floor-plans' = any(tabs) from public.crm_readers where user_id = auth.uid()
    ), true)));
  end if;
end;
$$;

commit;
