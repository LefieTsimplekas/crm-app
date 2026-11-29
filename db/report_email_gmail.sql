create table if not exists public.report_email_gmail_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  request_id uuid not null,
  provider_id text,
  primary key (user_id, request_id)
);

alter table public.report_email_gmail_attempts enable row level security;
revoke all on public.report_email_gmail_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.report_email_gmail_attempts to service_role;
