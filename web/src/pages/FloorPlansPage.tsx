import { Anchor, Button, Group, Stack, Text, TextInput, Title } from '@mantine/core';
import { useState } from 'react';
import classes from './FloorPlansPage.module.css';

const sharePointHost = 'tifhelexpo-my.sharepoint.com';

function pdfUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if (
      url.origin === `https://${sharePointHost}` &&
      !url.username &&
      !url.password &&
      (/\.pdf$/i.test(url.pathname) || url.pathname.startsWith('/:b:/'))
    ) {
      return url.href;
    }
  } catch {
    // Το πεδίο εμφανίζει το ίδιο μήνυμα για κενό ή μη έγκυρο σύνδεσμο.
  }
  return null;
}

export function FloorPlansPage() {
  const [input, setInput] = useState('');
  const [preview, setPreview] = useState<{ url: string; revision: number }>();
  const [error, setError] = useState('');

  return (
    <Stack gap="sm">
      <Title order={2}>Κατόψεις</Title>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const url = pdfUrl(input);
          if (!url) {
            setError('Βάλε τον σύνδεσμο ενός PDF από το εταιρικό OneDrive.');
            return;
          }
          setError('');
          setPreview({ url, revision: (preview?.revision ?? 0) + 1 });
        }}
      >
        <Group align="flex-end">
          <TextInput
            type="url"
            label="Σύνδεσμος PDF από OneDrive"
            placeholder="Επικόλλησε τον σύνδεσμο του αρχείου"
            value={input}
            onChange={(event) => {
              setInput(event.currentTarget.value);
              setError('');
            }}
            error={error}
            className={classes.linkInput}
            required
          />
          <Button type="submit">Προβολή κάτοψης</Button>
        </Group>
      </form>
      {preview && (
        <>
          <Group>
            <Button variant="default" onClick={() => setPreview({ ...preview, revision: preview.revision + 1 })}>
              Ανανέωση προβολής
            </Button>
            <Anchor href={preview.url} target="_blank" rel="noopener noreferrer">
              Άνοιγμα στο OneDrive
            </Anchor>
          </Group>
          <Text size="sm" c="dimmed">
            Αν η προβολή μείνει κενή ή ζητήσει σύνδεση, άνοιξε το PDF στο OneDrive με τον εταιρικό σου λογαριασμό.
          </Text>
          <iframe
            className={classes.viewer}
            key={preview.revision}
            src={preview.url}
            title="Προβολή PDF κάτοψης"
            referrerPolicy="no-referrer"
          />
        </>
      )}
    </Stack>
  );
}
