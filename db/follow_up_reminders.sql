begin;

create table if not exists public.follow_up_reminders (
  id uuid primary key,
  lead_id bigint not null references public.leads(id) on delete cascade,
  due_on date not null,
  note text not null check (char_length(btrim(note)) between 1 and 500),
  completed_at timestamptz
);

create index if not exists pending_follow_up_reminders
  on public.follow_up_reminders (due_on, id) where completed_at is null;
create index if not exists follow_up_reminders_by_lead on public.follow_up_reminders (lead_id);

alter table public.follow_up_reminders enable row level security;
revoke all on public.follow_up_reminders from public, anon, authenticated;
grant select on public.follow_up_reminders to authenticated;
grant insert (id, lead_id, due_on, note), update (due_on, completed_at)
  on public.follow_up_reminders to authenticated;

drop policy if exists follow_up_read on public.follow_up_reminders;
create policy follow_up_read on public.follow_up_reminders for select to authenticated
using (
  (select coalesce((
    select tabs && array['tracking', 'companies', 'history', 'summary']
    from public.crm_readers where user_id = auth.uid()
  ), true))
  and exists (select 1 from public.leads where id = follow_up_reminders.lead_id)
);
drop policy if exists follow_up_create on public.follow_up_reminders;
create policy follow_up_create on public.follow_up_reminders for insert to authenticated
with check (
  (select public.crm_can_edit()) and due_on >= (now() at time zone 'Europe/Athens')::date
  and exists (select 1 from public.leads where id = follow_up_reminders.lead_id)
);
drop policy if exists follow_up_update on public.follow_up_reminders;
create policy follow_up_update on public.follow_up_reminders for update to authenticated
using ((select public.crm_can_edit()) and completed_at is null)
with check ((select public.crm_can_edit()) and (
  completed_at is not null or due_on >= (now() at time zone 'Europe/Athens')::date
));

create or replace function public.save_action_with_follow_up(
  p_company_code integer, p_year integer, p_action jsonb, p_updates jsonb,
  p_reminder_id uuid, p_due_on date, p_note text
)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  lead_record public.leads;
  action_record public.actions;
  activity_day date := (p_action ->> 'action_date')::date;
  description text := nullif(btrim(p_action ->> 'description'), '');
begin
  if not public.crm_can_edit() then
    raise exception using errcode = '42501', message = 'Ο λογαριασμός έχει μόνο δικαίωμα ανάγνωσης.';
  end if;

  -- Match the lock order of save_action_with_lead and the company/lead deletion flows.
  perform code from public.companies where code = p_company_code for update;
  select * into lead_record from public.leads where company_code = p_company_code and year = p_year;
  if not found then
    raise exception using errcode = '22023', message = 'Το lead δεν είναι πλέον διαθέσιμο.';
  end if;

  if exists (select 1 from public.follow_up_reminders where id = p_reminder_id and lead_id = lead_record.id) then
    return jsonb_build_object('lead', to_jsonb(lead_record), 'action', null);
  end if;

  if activity_day is null or activity_day > (now() at time zone 'Europe/Athens')::date or description is null then
    raise exception using errcode = '22023', message = 'Ελέγξτε την ημερομηνία και την περιγραφή της ενέργειας.';
  end if;

  insert into public.follow_up_reminders(id, lead_id, due_on, note)
  values (p_reminder_id, lead_record.id, p_due_on, btrim(p_note));

  if p_updates is not null and p_updates <> '{}'::jsonb then
    return public.save_action_with_lead(p_company_code, p_year, p_action, p_updates);
  end if;

  insert into public.actions(company_code, lead_year, action_date, type, description, handler)
  values (p_company_code, p_year, activity_day, coalesce(p_action ->> 'type', 'Σχόλιο'),
    description, p_action ->> 'handler')
  returning * into action_record;
  return jsonb_build_object('lead', to_jsonb(lead_record), 'action', to_jsonb(action_record));
end;
$$;

revoke all on function public.save_action_with_follow_up(integer, integer, jsonb, jsonb, uuid, date, text)
  from public, anon;
grant execute on function public.save_action_with_follow_up(integer, integer, jsonb, jsonb, uuid, date, text)
  to authenticated;

commit;
