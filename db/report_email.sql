create table if not exists public.report_email_quota (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  attempts integer not null
);

alter table public.report_email_quota enable row level security;
revoke all on public.report_email_quota from public, anon, authenticated;

create or replace function public.reserve_report_email(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  hour_start timestamptz := date_trunc('hour', now(), 'UTC');
begin
  insert into public.report_email_quota as quota (user_id, window_start, attempts)
  values (p_user_id, hour_start, 1)
  on conflict (user_id) do update
    set window_start = excluded.window_start,
        attempts = case when quota.window_start = excluded.window_start then quota.attempts + 1 else 1 end
    where quota.window_start < excluded.window_start
       or (quota.window_start = excluded.window_start and quota.attempts < 10);
  return found;
end;
$$;

revoke all on function public.reserve_report_email(uuid) from public, anon, authenticated;
grant execute on function public.reserve_report_email(uuid) to service_role;
