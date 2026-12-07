begin;

alter table public.leads add column if not exists weekly_confirmed_at timestamptz;

-- Remember the old label for the rest of the transaction when Settings renames the winning stage.
create or replace function public.weekly_remember_winning_stage_rename()
returns trigger language plpgsql set search_path = ''
as $$
begin
  perform set_config('crm.weekly_old_winning_stage', old.value, true);
  return new;
end;
$$;

drop trigger if exists weekly_remember_winning_stage_rename on public.lists;
create trigger weekly_remember_winning_stage_rename
after update of value on public.lists for each row
when (old.list_name = 'Πορεία ενδιαφέροντος' and old.position = 5 and old.value is distinct from new.value)
execute function public.weekly_remember_winning_stage_rename();

create or replace function public.weekly_set_confirmed_at()
returns trigger language plpgsql set search_path = ''
as $$
declare
  winning_stage text;
begin
  select value into winning_stage from public.lists
  where list_name = 'Πορεία ενδιαφέροντος' and position = 5;

  if winning_stage is null or new.stage is distinct from winning_stage then
    new.weekly_confirmed_at := null;
  elsif tg_op = 'UPDATE' then
    if old.stage = winning_stage or old.stage = nullif(current_setting('crm.weekly_old_winning_stage', true), '') then
      new.weekly_confirmed_at := old.weekly_confirmed_at;
    else
      new.weekly_confirmed_at := statement_timestamp();
    end if;
  else
    new.weekly_confirmed_at := statement_timestamp();
  end if;
  return new;
end;
$$;

drop trigger if exists weekly_set_confirmed_at on public.leads;
create trigger weekly_set_confirmed_at
before insert or update of stage, weekly_confirmed_at on public.leads
for each row execute function public.weekly_set_confirmed_at();

revoke all on function public.weekly_set_confirmed_at(),
  public.weekly_remember_winning_stage_rename() from public, anon, authenticated;

create table if not exists public.weekly_crm_email_runs (
  year integer not null,
  week_start date not null,
  payload jsonb not null,
  accepted_at timestamptz,
  primary key (year, week_start)
);

alter table public.weekly_crm_email_runs enable row level security;
revoke all on public.weekly_crm_email_runs from public, anon, authenticated;
grant select, update (accepted_at) on public.weekly_crm_email_runs to service_role;

create or replace function public.prepare_weekly_crm_email(p_year integer, p_at timestamptz default now())
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  local_time timestamp := p_at at time zone 'Europe/Athens';
  monday date := local_time::date;
  -- Convert local midnights separately so a DST week still covers seven local calendar days.
  previous_start timestamptz := (monday - 7)::timestamp at time zone 'Europe/Athens';
  previous_end timestamptz := monday::timestamp at time zone 'Europe/Athens';
  report jsonb;
begin
  if extract(isodow from local_time) <> 1 or local_time::time < time '09:00'
     or local_time::time >= time '10:00' then
    return null;
  end if;

  if not exists (select 1 from public.lists where list_name = 'Πορεία ενδιαφέροντος' and position = 5) then
    raise exception 'Missing confirmed stage in Πορεία ενδιαφέροντος';
  end if;

  select payload into report from public.weekly_crm_email_runs
  where year = p_year and week_start = monday and accepted_at is null;
  if found then return report; end if;
  if exists (select 1 from public.weekly_crm_email_runs where year = p_year and week_start = monday) then
    return null;
  end if;

  with edition as (
    select lead.*, stage.value is not null as confirmed,
           coalesce(nullif(btrim(lead.hall), ''), 'Χωρίς περίπτερο') as hall_label
    from public.leads lead
    left join public.lists stage
      on stage.list_name = 'Πορεία ενδιαφέροντος' and stage.position = 5 and stage.value = lead.stage
    where lead.year = p_year
  ),
  halls as (
    select min(hall_label) as hall, coalesce(sum(agreed_amount), 0) as amount,
           count(*) as confirmed, count(*) filter (where agreed_amount is null) as missing
    from edition
    where confirmed
    group by public.stand_hall_key(hall_label)
  ),
  expiring as (
    select company.name as company, booking.hall, booking.stand, booking.expires_on
    from public.stand_bookings booking
    join edition lead on lead.id = booking.lead_id
    join public.companies company on company.code = lead.company_code
    where booking.status = 'held' and booking.expires_on >= monday and booking.expires_on < monday + 7
  )
  insert into public.weekly_crm_email_runs (year, week_start, payload)
  select p_year, monday, jsonb_build_object(
    'week_start', monday,
    'period_start', monday - 7,
    'period_end', monday - 1,
    'new_leads', (select count(*) from edition where created_at >= previous_start and created_at < previous_end),
    'new_confirmed', (select count(*) from edition where confirmed
                       and weekly_confirmed_at >= previous_start and weekly_confirmed_at < previous_end),
    'halls', (select coalesce(jsonb_agg(to_jsonb(halls) order by hall), '[]'::jsonb) from halls),
    'expiring', (select coalesce(jsonb_agg(to_jsonb(expiring) order by expires_on, hall, stand), '[]'::jsonb) from expiring)
  )
  on conflict (year, week_start) do nothing;

  select payload into report from public.weekly_crm_email_runs
  where year = p_year and week_start = monday and accepted_at is null;
  return report;
end;
$$;

revoke all on function public.prepare_weekly_crm_email(integer, timestamptz) from public, anon, authenticated;
grant execute on function public.prepare_weekly_crm_email(integer, timestamptz) to service_role;

commit;
