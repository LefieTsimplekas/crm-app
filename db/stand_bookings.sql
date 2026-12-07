begin;

create unique index if not exists leads_id_year_key on public.leads(id, year);

create or replace function public.stand_hall_key(value text)
returns text language sql immutable strict set search_path = ''
as $$
  select regexp_replace(regexp_replace(lower(value), '[[:space:]]+', '', 'g'), '^(hall|περίπτερο|περιπτερο)', '');
$$;

create table if not exists public.stand_bookings (
  id bigint generated always as identity primary key,
  lead_id bigint not null,
  year integer not null,
  hall text not null check (length(hall) <= 100),
  stand text not null check (length(stand) <= 50 and stand !~ '[/,;+]'),
  hall_key text generated always as (public.stand_hall_key(hall)) stored,
  stand_key text generated always as (regexp_replace(lower(stand), '[[:space:]]+', '', 'g')) stored,
  status text not null check (status in ('held', 'confirmed', 'released')),
  expires_on date,
  version integer not null default 1,
  check (hall_key <> '' and stand_key <> ''),
  check (status <> 'held' or expires_on is not null),
  foreign key (lead_id, year) references public.leads(id, year) on delete cascade on update cascade
);

create unique index if not exists active_stand_booking_key
  on public.stand_bookings(year, hall_key, stand_key) where status <> 'released';
create index if not exists stand_bookings_lead_key on public.stand_bookings(lead_id);

-- Both ways of confirming a stand take the same transaction lock before checking its owner.
create or replace function public.lock_stand_location(edition integer, hall text, stand text)
returns void language sql strict set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended(
    jsonb_build_array(edition, public.stand_hall_key(hall), regexp_replace(lower(stand), '[[:space:]]+', '', 'g'))::text, 0
  ));
$$;

revoke all on function public.lock_stand_location(integer, text, text) from public, anon;
grant execute on function public.lock_stand_location(integer, text, text) to authenticated, service_role;

create or replace function public.check_stand_booking()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
  end if;
  if new.status <> 'released' then
    perform public.lock_stand_location(new.year, new.hall, new.stand);
  end if;
  -- Keep confirmed locations in existing lead records reserved as well.
  if new.status <> 'released' and exists (
    select 1
    from public.leads as lead
    join public.lists as stage
      on stage.list_name = 'Πορεία ενδιαφέροντος' and stage.position = 5 and stage.value = lead.stage
    cross join lateral regexp_split_to_table(lead.stand, '[/,;+]') as assigned(stand)
    where lead.id <> new.lead_id and lead.year = new.year
      and public.stand_hall_key(lead.hall) = public.stand_hall_key(new.hall)
      and regexp_replace(lower(assigned.stand), '[[:space:]]+', '', 'g') =
          regexp_replace(lower(new.stand), '[[:space:]]+', '', 'g')
  ) then
    raise exception using errcode = '23505', message = 'Stand already confirmed on another lead.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_stand_booking on public.stand_bookings;
create trigger check_stand_booking before insert or update on public.stand_bookings
for each row execute function public.check_stand_booking();

create or replace function public.check_confirmed_lead_stand()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  location text;
begin
  if tg_op = 'UPDATE' then
    if row(new.year, new.hall, new.stand, new.stage) is not distinct from
       row(old.year, old.hall, old.stand, old.stage) then
      return new;
    end if;
  end if;
  if new.hall is null or new.stand is null or not exists (
    select 1 from public.lists
    where list_name = 'Πορεία ενδιαφέροντος' and position = 5 and value = new.stage
  ) then
    return new;
  end if;
  for location in
    select distinct regexp_replace(lower(part), '[[:space:]]+', '', 'g') as key
    from regexp_split_to_table(new.stand, '[/,;+]') as parts(part)
    order by key
  loop
    if location = '' then continue; end if;
    perform public.lock_stand_location(new.year, new.hall, location);
    if exists (
      select 1 from public.stand_bookings as booking
      where booking.year = new.year and booking.lead_id <> new.id and booking.status <> 'released'
        and booking.hall_key = public.stand_hall_key(new.hall) and booking.stand_key = location
    ) then
      raise exception using errcode = 'P0001', message = 'Το stand είναι ήδη δεσμευμένο για άλλο lead.';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists check_confirmed_lead_stand on public.leads;
create trigger check_confirmed_lead_stand before insert or update of year, hall, stand, stage on public.leads
for each row execute function public.check_confirmed_lead_stand();

alter table public.stand_bookings enable row level security;
revoke all on public.stand_bookings from public, anon, authenticated;
grant select on public.stand_bookings to authenticated;
grant insert (lead_id, year, hall, stand, status, expires_on),
      update (hall, stand, status, expires_on) on public.stand_bookings to authenticated;

drop policy if exists stand_bookings_read on public.stand_bookings;
create policy stand_bookings_read on public.stand_bookings for select to authenticated using (true);
drop policy if exists stand_bookings_insert on public.stand_bookings;
create policy stand_bookings_insert on public.stand_bookings for insert to authenticated
with check ((select public.crm_can_edit()));
drop policy if exists stand_bookings_update on public.stand_bookings;
create policy stand_bookings_update on public.stand_bookings for update to authenticated
using ((select public.crm_can_edit())) with check ((select public.crm_can_edit()));

commit;
