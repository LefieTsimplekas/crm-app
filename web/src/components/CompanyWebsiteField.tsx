import { Anchor, Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { lookupFailed, suggestWebsite } from '../data/websiteSuggestions';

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
