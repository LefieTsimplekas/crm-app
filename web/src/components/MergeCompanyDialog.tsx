import { Alert, List, Select, Text } from '@mantine/core';
import { useState, type SubmitEvent } from 'react';
import { store } from '../data/store';
import { supabase } from '../data/supabase';
import { useData } from '../data/useData';
import type { Company } from '../domain/types';
import { CompanyFormDialog } from './CompanyFormDialog';

type MergePreview = {
  revision: string;
  keepName: string;
  duplicateName: string;
  years: number[];
  conflicts: number[];
  contacts: number;
  actions: number;
};

export function MergeCompanyDialog({
  company,
  onClose,
  onSaved,
}: {
  company: Company;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { derived } = useData();
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || preview?.conflicts.length) return;
    if (!duplicate) {
      setError('Επιλέξτε τη διπλή εταιρεία.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const { data, error: resultError } = await supabase.rpc('merge_companies', {
        p_keep: company.code,
        p_duplicate: Number(duplicate),
        p_expected_revision: preview?.revision ?? null,
      });
      if (resultError) {
        setPreview(null);
        setError(
          resultError.code === 'PGRST202'
            ? 'Η συγχώνευση χρειάζεται ενεργοποίηση στο Supabase.'
            : resultError.message,
        );
        return;
      }
      if (!preview) {
        setPreview(data as MergePreview);
        return;
      }
      await store.load();
      onSaved('Η συγχώνευση ολοκληρώθηκε.');
    } catch {
      setPreview(null);
      setError('Δεν επιβεβαιώθηκε το αποτέλεσμα. Ανανεώστε τις καρτέλες πριν ξαναδοκιμάσετε.');
    } finally {
      setPending(false);
    }
  }

  return (
    <CompanyFormDialog
      title="Συγχώνευση διπλής εταιρείας"
      submitLabel={
        preview?.conflicts.length ? 'Υπάρχουν κοινές χρονιές' : preview ? 'Επιβεβαίωση συγχώνευσης' : 'Προεπισκόπηση'
      }
      submitDisabled={Boolean(preview?.conflicts.length)}
      pending={pending}
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
    >
      <Text size="sm">
        Καρτέλα που κρατάς <strong>{company.name}</strong> · Κωδ. {company.code}
      </Text>
      <Select
        label="Διπλή εταιρεία"
        placeholder="Αναζήτηση με επωνυμία ή κωδικό"
        searchable
        nothingFoundMessage="Δεν βρέθηκε εταιρεία."
        limit={30}
        value={duplicate}
        disabled={pending}
        data={Array.from(derived.companies.values())
          .filter(({ code }) => code !== company.code)
          .map(({ code, name }) => ({ value: String(code), label: `${code} · ${name}` }))}
        onChange={(value) => {
          setDuplicate(value);
          setPreview(null);
          setError('');
        }}
      />
      {preview && (
        <>
          <Text size="sm">
            Από <strong>{preview.duplicateName}</strong> προς <strong>{preview.keepName}</strong>
          </Text>
          <List size="sm" withPadding>
            <List.Item>Χρονιές leads προς μεταφορά · {preview.years.join(', ') || 'καμία'}</List.Item>
            <List.Item>Επαφές · {preview.contacts}</List.Item>
            <List.Item>Ενέργειες · {preview.actions}</List.Item>
          </List>
          {preview.conflicts.length ? (
            <Alert color="orange" role="status">
              Υπάρχει lead και στις δύο καρτέλες για {preview.conflicts.join(', ')}. Συγκρίνετε πρώτα τα δύο leads και
              κρατήστε τα στοιχεία που χρειάζεστε στη σωστή καρτέλα πριν αφαιρέσετε το διπλό lead. Η συγχώνευση είναι
              διαθέσιμη όταν απομένει ένα lead ανά χρονιά.
            </Alert>
          ) : (
            <Alert color="orange">
              Οι εγγραφές θα μεταφερθούν και η διπλή καρτέλα θα αφαιρεθεί. Στα στοιχεία εταιρείας θα διατηρηθούν οι
              υπάρχουσες τιμές της καρτέλας που κρατάς και θα συμπληρωθούν τα κενά από τη διπλή καρτέλα.
            </Alert>
          )}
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
