-- Requires db/crm_readers.sql.
begin;

create table if not exists public.offer_versions (
  id uuid primary key,
  lead_id bigint not null references public.leads(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object'
    and snapshot ?& array['company', 'hall', 'stand', 'prefs', 'quantities', 'extraDiscount']
    and jsonb_typeof(snapshot->'company') = 'string'
    and jsonb_typeof(snapshot->'hall') = 'string'
    and jsonb_typeof(snapshot->'stand') = 'string'
    and jsonb_typeof(snapshot->'prefs') = 'object'
    and jsonb_typeof(snapshot->'quantities') = 'object'
    and octet_length(snapshot::text) <= 32768
  )
);

create index if not exists offer_versions_lead_created
  on public.offer_versions (lead_id, created_at desc, id desc);

alter table public.offer_versions enable row level security;
revoke all on public.offer_versions from public, anon, authenticated;
grant select on public.offer_versions to authenticated;
grant insert (id, lead_id, amount, snapshot) on public.offer_versions to authenticated;

drop policy if exists offer_versions_read on public.offer_versions;
create policy offer_versions_read on public.offer_versions
  for select to authenticated using (true);

drop policy if exists offer_versions_insert on public.offer_versions;
create policy offer_versions_insert on public.offer_versions
  for insert to authenticated with check (
    created_by = (select auth.uid()) and (select public.crm_can_edit())
  );

commit;
