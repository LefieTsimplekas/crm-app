-- Run only in the separate Supabase project for the local Express test.
begin;

create table if not exists public.express_test_leads (
  id integer primary key,
  company text not null,
  year integer not null,
  stage text not null
);

alter table public.express_test_leads enable row level security;
revoke all on public.express_test_leads from public, anon, authenticated;
grant select on public.express_test_leads to anon;

drop policy if exists express_test_leads_read on public.express_test_leads;
create policy express_test_leads_read on public.express_test_leads
  for select to anon using (true);

insert into public.express_test_leads (id, company, year, stage) values
  (1, 'Demo Solar', 2027, 'Νέο ενδιαφέρον'),
  (2, 'Demo Recycling', 2027, 'Έγινε προσφορά')
on conflict (id) do nothing;

commit;
