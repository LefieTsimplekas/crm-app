import { Anchor, Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { supabase } from '../data/supabase';
import { companyWebsite } from '../domain/companyWebsite';

const messages: Record<string, string> = {
  missing_secret: 'Λείπει η ρύθμιση Tavily ή Groq στο Supabase.',
  tavily_limit: 'Έφτασες στο όριο του Tavily. Έλεγξε τη διαθέσιμη χρήση στον λογαριασμό Tavily.',
  groq_limit: 'Το Groq έφτασε προσωρινά στο όριο χρήσης. Δοκίμασε αργότερα.',
  read_only: 'Η εύρεση ιστοτόπου είναι διαθέσιμη σε χρήστες με δικαίωμα επεξεργασίας.',
  not_authenticated: 'Συνδέσου ξανά στο CRM για να κάνεις αναζήτηση.',
  timeout: 'Η αναζήτηση καθυστέρησε. Δοκίμασε ξανά.',
};
const lookupFailed = 'Η αναζήτηση ιστοτόπου δεν ολοκληρώθηκε.';

async function suggestWebsite(name: string, country: string) {
  const { data, error } = await supabase.functions.invoke<{ website: string | null }>('suggest-website', {
    body: { name, country },
  });
  if (error) {
    const response = error.context as Response | undefined;
    if (response?.status === 404)
      throw new Error('Η λειτουργία εύρεσης ιστοτόπου δεν έχει ενεργοποιηθεί στο Supabase.');
    const body = await response?.json().catch(() => null);
    const code = typeof body?.error === 'string' ? body.error : '';
    throw new Error(Object.hasOwn(messages, code) ? messages[code] : lookupFailed);
  }
  return typeof data?.website === 'string' && /^https?:\/\//i.test(data.website)
    ? (companyWebsite(data.website) ?? null)
    : null;
}

export function CompanyWebsiteField({ name, initial, disabled }: { name: string; initial: string; disabled: boolean }) {
  const [website, setWebsite] = useState(initial);
  const [pending, setPending] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>();
  const [error, setError] = useState('');

  async function search(form: HTMLFormElement | null) {
    if (pending) return;
    const country = form ? String(new FormData(form).get('country') ?? '') : '';
    setPending(true);
    setSuggestion(undefined);
    setError('');
    try {
      setSuggestion(await suggestWebsite(name, country));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : lookupFailed);
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack gap="xs">
      <TextInput
        label="Ιστότοπος"
        name="website"
        placeholder="example.gr"
        inputMode="url"
        maxLength={2000}
        value={website}
        onChange={(event) => setWebsite(event.currentTarget.value)}
        disabled={disabled}
      />
      {import.meta.env.MODE !== 'demo' && (
        <Group gap="xs">
          <Button
            type="button"
            variant="default"
            size="xs"
            disabled={disabled}
            loading={pending}
            onClick={(event) => void search(event.currentTarget.form)}
          >
            Εύρεση ιστοτόπου
          </Button>
        </Group>
      )}
      {suggestion && (
        <Stack gap="xs">
          <Text size="xs" role="status" style={{ overflowWrap: 'anywhere' }}>
            Προτεινόμενος ιστότοπος ·{' '}
            <Anchor href={suggestion} target="_blank" rel="noopener noreferrer" size="xs">
              {suggestion}
            </Anchor>
          </Text>
          <Group>
            <Button
              type="button"
              size="xs"
              disabled={disabled}
              onClick={() => {
                setWebsite(suggestion);
                setSuggestion(undefined);
              }}
            >
              Χρήση ιστοτόπου
            </Button>
          </Group>
        </Stack>
      )}
      {suggestion === null && (
        <Text size="xs" role="status">
          Δεν βρέθηκε επίσημος ιστότοπος με σαφή αντιστοίχιση.
        </Text>
      )}
      {error && (
        <Text size="xs" role="alert" c="red">
          {error}
        </Text>
      )}
    </Stack>
  );
}
