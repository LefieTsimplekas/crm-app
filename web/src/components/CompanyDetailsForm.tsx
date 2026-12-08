import { Alert, NativeSelect, SimpleGrid, TextInput } from '@mantine/core';
import { useState, type SubmitEvent } from 'react';
import { sectorCompany } from '../data/sectorSuggestions';
import { store } from '../data/store';
import { supabase } from '../data/supabase';
import { useData } from '../data/useData';
import { companyWebsite } from '../domain/companyWebsite';
import { listValues } from '../domain/derive';
import type { CompanyRow } from '../domain/types';
import { CompanyFormDialog } from './CompanyFormDialog';
import { CountrySelect } from './CountrySelect';
import { SectorSuggestionButton } from './SectorSuggestionButton';

const selectFields = [
  ['sector', 'Κλάδος'],
  ['fgret', 'FG/RET'],
  ['tellody', 'Tellody'],
] as const;

export function CompanyDetailsForm({
  company,
  rename,
  onClose,
  onSaved,
}: {
  company: CompanyRow;
  rename: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { data } = useData();
  const [sector, setSector] = useState(company.sector ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError('');
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim() || null;
    const name = field('name')?.replace(/\s+/g, ' ');
    if (rename && !name) {
      setError('Συμπληρώστε την επωνυμία της εταιρείας.');
      return;
    }
    const website = companyWebsite(field('website'));
    if (website === undefined) {
      setError('Συμπληρώστε έγκυρο ιστότοπο, π.χ. example.gr.');
      return;
    }
    const values = rename
      ? { name }
      : {
          sector: field('sector'),
          country: field('country'),
          fgret: field('fgret'),
          tellody: field('tellody'),
          files_link: field('files_link'),
          website,
        };
    const changed = Object.fromEntries(
      Object.entries(values).filter(
        ([key, value]) => value !== (String(company[key as keyof CompanyRow] ?? '').trim() || null),
      ),
    );
    if (!Object.keys(changed).length) {
      onClose();
      return;
    }

    setPending(true);
    try {
      const { data, error } = await supabase
        .from('companies')
        .update(changed)
        .eq('code', company.code)
        .select()
        .maybeSingle<CompanyRow>();
      if (error?.code === '23505' && rename) {
        setError('Υπάρχει ήδη εταιρεία με αυτή την επωνυμία.');
        return;
      }
      if (error || !data) {
        setError(error?.message ?? 'Η εταιρεία δεν είναι πλέον διαθέσιμη.');
        return;
      }
      store.apply('companies', 'upsert', { ...data });
      onSaved(rename ? 'Η εταιρεία μετονομάστηκε.' : 'Τα στοιχεία της εταιρείας ενημερώθηκαν.');
    } catch {
      setError('Η αποθήκευση δεν ολοκληρώθηκε. Δοκιμάστε ξανά.');
    } finally {
      setPending(false);
    }
  }

  return (
    <CompanyFormDialog
      title={rename ? 'Μετονομασία εταιρείας' : 'Στοιχεία εταιρείας'}
      submitLabel="Αποθήκευση"
      pending={pending}
      onClose={onClose}
      onSubmit={(event) => void save(event)}
    >
      <TextInput label="Εταιρεία" readOnly value={`${company.code} · ${company.name}`} />
      {rename ? (
        <TextInput
          label="Νέα επωνυμία"
          name="name"
          defaultValue={company.name}
          data-autofocus
          required
          disabled={pending}
        />
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
            {selectFields.map(([key, label]) => {
              const value = (key === 'sector' ? sector : company[key]) ?? '';
              return (
                <NativeSelect
                  key={key}
                  name={key}
                  label={label}
                  data={[
                    { value: '', label: '—' },
                    ...new Set([...listValues(data.lists, label), value].filter(Boolean)),
                  ]}
                  {...(key === 'sector'
                    ? {
                        value,
                        onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setSector(event.currentTarget.value),
                      }
                    : { defaultValue: value })}
                  data-autofocus={key === 'sector' ? true : undefined}
                  disabled={pending}
                />
              );
            })}
            <CountrySelect initial={company.country ?? ''} disabled={pending} />
            <TextInput
              label="Ιστότοπος"
              name="website"
              placeholder="example.gr"
              inputMode="url"
              maxLength={2000}
              defaultValue={company.website ?? ''}
              disabled={pending}
            />
          </SimpleGrid>
          <SectorSuggestionButton
            disabled={pending}
            sectors={listValues(data.lists, 'Κλάδος')}
            request={(form) => {
              const current = store.getSnapshot().derived.companies.get(company.code);
              const country = form ? String(new FormData(form).get('country') ?? '') : (company.country ?? '');
              return current
                ? { ...sectorCompany(current), country }
                : { code: company.code, name: company.name, country, domain: '' };
            }}
            onChoose={setSector}
          />
          <TextInput
            label="Σύνδεσμος αρχείων"
            name="files_link"
            defaultValue={company.files_link ?? ''}
            disabled={pending}
          />
        </>
      )}
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
    </CompanyFormDialog>
  );
}
