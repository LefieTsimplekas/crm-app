begin;

-- A preview returns a revision that must still match when the merge is confirmed.
create or replace function public.merge_companies(
  p_keep integer, p_duplicate integer, p_expected_revision text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  keep_company public.companies;
  duplicate_company public.companies;
  keep_latest integer;
  duplicate_latest integer;
  conflict_years integer[];
  duplicate_years integer[];
  contact_count integer;
  action_count integer;
  revision text;
  snapshot jsonb;
begin
  if p_keep is null or p_duplicate is null or p_keep = p_duplicate then
    raise exception 'Επιλέξτε δύο διαφορετικές εταιρείες.';
  end if;

  -- Parent locks prevent new foreign-key references while moving existing rows.
  perform 1 from public.companies where code in (p_keep, p_duplicate) order by code for update;
  select * into keep_company from public.companies where code = p_keep;
  select * into duplicate_company from public.companies where code = p_duplicate;
  if keep_company.code is null or duplicate_company.code is null then
    raise exception 'Μία από τις εταιρείες δεν είναι πλέον διαθέσιμη.';
  end if;

  perform 1 from public.leads where company_code in (p_keep, p_duplicate) order by id for update;
  perform 1 from public.contacts where company_code in (p_keep, p_duplicate) order by id for update;
  perform 1 from public.actions where company_code in (p_keep, p_duplicate) order by id for update;

  select array_agg(year order by year), max(year) into duplicate_years, duplicate_latest
  from public.leads where company_code = p_duplicate;
  select max(year) into keep_latest from public.leads where company_code = p_keep;
  select array_agg(year order by year) into conflict_years
  from public.leads where company_code = p_keep and year = any(duplicate_years);
  select count(*) into contact_count from public.contacts where company_code = p_duplicate;
  select count(*) into action_count from public.actions where company_code = p_duplicate;

  revision := md5(jsonb_build_array(
    to_jsonb(keep_company), to_jsonb(duplicate_company),
    (select jsonb_agg(to_jsonb(l) order by id) from public.leads l where company_code in (p_keep, p_duplicate)),
    (select jsonb_agg(to_jsonb(c) order by id) from public.contacts c where company_code in (p_keep, p_duplicate)),
    (select jsonb_agg(to_jsonb(a) order by id) from public.actions a where company_code in (p_keep, p_duplicate))
  )::text);
  snapshot := jsonb_build_object(
    'revision', revision,
    'keepName', keep_company.name, 'duplicateName', duplicate_company.name,
    'years', coalesce(duplicate_years, '{}'), 'conflicts', coalesce(conflict_years, '{}'),
    'contacts', contact_count, 'actions', action_count
  );
  if p_expected_revision is null then return snapshot; end if;
  if p_expected_revision <> revision then
    raise exception 'Οι καρτέλες άλλαξαν. Ανοίξτε ξανά την προεπισκόπηση.';
  end if;
  if cardinality(conflict_years) > 0 then
    raise exception 'Υπάρχουν leads και στις δύο καρτέλες για τις χρονιές %.', conflict_years;
  end if;

  update public.companies
  set sector = coalesce(nullif(btrim(sector), ''), duplicate_company.sector),
      country = coalesce(nullif(btrim(country), ''), duplicate_company.country),
      fgret = coalesce(nullif(btrim(fgret), ''), duplicate_company.fgret),
      tellody = coalesce(nullif(btrim(tellody), ''), duplicate_company.tellody),
      website = coalesce(nullif(btrim(website), ''), duplicate_company.website),
      list_id = coalesce(nullif(btrim(list_id), ''), duplicate_company.list_id),
      files_link = coalesce(nullif(btrim(files_link), ''), duplicate_company.files_link)
  where code = p_keep;

  update public.leads set company_code = p_keep where company_code = p_duplicate;
  update public.contacts
  set company_code = p_keep,
      is_primary = is_primary and not exists (
        select 1 from public.contacts where company_code = p_keep and is_primary
      )
  where company_code = p_duplicate;

  -- Unassigned actions were displayed under each company's latest lead.
  update public.actions set lead_year = keep_latest
  where company_code = p_keep and coalesce(lead_year, 0) = 0 and keep_latest < duplicate_latest;
  update public.actions
  set company_code = p_keep,
      lead_year = case
        when coalesce(lead_year, 0) = 0 and duplicate_latest < keep_latest then duplicate_latest
        else lead_year
      end
  where company_code = p_duplicate;

  delete from public.companies where code = p_duplicate;
  if not found then raise exception 'Η διπλή εταιρεία δεν αφαιρέθηκε.'; end if;
  return snapshot;
end;
$$;

revoke all on function public.merge_companies(integer, integer, text) from public, anon;
grant execute on function public.merge_companies(integer, integer, text) to authenticated;

commit;
