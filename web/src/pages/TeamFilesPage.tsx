import { Alert, Anchor, Button, Group, Paper, Stack, TextInput, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { CompanyFormDialog } from '../components/CompanyFormDialog';
import { copyText } from '../components/Emails';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { supabase } from '../data/supabase';
import { TeamWorkbookPreview } from './TeamWorkbookPreview';

type TeamFile = { title: string; url: string; preview_object?: string | null };
type FilesState = { status: 'loading' | 'error' } | { status: 'ready'; files: TeamFile[] };

const demo = import.meta.env.MODE === 'demo';

function isSecureLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function TeamFilesPage({ readOnly }: { readOnly: boolean }) {
  const [state, setState] = useState<FilesState>(demo ? { status: 'ready', files: [] } : { status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<TeamFile | 'new'>();
  const [preview, setPreview] = useState<{ title: string; object: string }>();
  const canEdit = !readOnly && !demo;

  function reload() {
    setState({ status: 'loading' });
    setAttempt((previous) => previous + 1);
  }

  useEffect(() => {
    if (demo) return;
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.from('team_files').select('*').order('title');
        if (error) throw error;
        if (active) setState({ status: 'ready', files: (data ?? []).filter(({ url }) => isSecureLink(url)) });
      } catch {
        if (active) setState({ status: 'error' });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <Stack gap="sm">
      <Title order={2}>Αρχεία ομάδας</Title>
      <Group justify="space-between">
        <Title order={3}>Χρήσιμοι σύνδεσμοι</Title>
        {canEdit && state.status === 'ready' && <Button onClick={() => setDraft('new')}>+ Νέος σύνδεσμος</Button>}
      </Group>
      {state.status === 'loading' ? (
        <Loading label="Φόρτωση αρχείων ομάδας…" />
      ) : state.status !== 'ready' ? (
        <ErrorView message="Δεν φορτώθηκαν οι χρήσιμοι σύνδεσμοι." onRetry={reload} />
      ) : state.files.length ? (
        <Stack component="ul" gap="xs" m={0} p={0} style={{ listStyle: 'none' }}>
          {state.files.map(({ title, url, preview_object }) => (
            <Paper key={title} component="li" withBorder p="sm">
              <Group justify="space-between">
                <strong>{title}</strong>
                <Group gap="sm">
                  {!!preview_object && (
                    <Button
                      variant="default"
                      size="compact-sm"
                      onClick={() => setPreview({ title, object: preview_object })}
                    >
                      Προεπισκόπηση
                    </Button>
                  )}
                  <Button
                    variant="default"
                    size="compact-sm"
                    aria-label={`Αντιγραφή: ${title}`}
                    onClick={() => void copyText(url, 'Ο σύνδεσμος αντιγράφηκε.')}
                  >
                    Αντιγραφή
                  </Button>
                  <Anchor href={url} target="_blank" rel="noopener noreferrer" aria-label={`Άνοιγμα: ${title}`}>
                    Άνοιγμα
                  </Anchor>
                  {canEdit && (
                    <Button
                      variant="subtle"
                      size="compact-sm"
                      aria-label={`Επεξεργασία: ${title}`}
                      onClick={() => setDraft({ title, url })}
                    >
                      Επεξεργασία
                    </Button>
                  )}
                </Group>
              </Group>
            </Paper>
          ))}
        </Stack>
      ) : (
        <Empty title="Δεν έχουν προστεθεί σύνδεσμοι." />
      )}
      {preview && <TeamWorkbookPreview {...preview} onClose={() => setPreview(undefined)} />}
      {canEdit && draft && (
        <TeamLinkForm
          original={draft === 'new' ? undefined : draft}
          onClose={() => setDraft(undefined)}
          onSaved={() => {
            setDraft(undefined);
            reload();
          }}
        />
      )}
    </Stack>
  );
}

function TeamLinkForm({
  original,
  onClose,
  onSaved,
}: {
  original?: TeamFile;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(original?.title ?? '');
  const [url, setUrl] = useState(original?.url ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);

  async function save() {
    if (pending || stale) return;
    if (!title.trim() || !isSecureLink(url.trim())) {
      setError('Συμπλήρωσε τίτλο και έγκυρο σύνδεσμο HTTPS.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const file = { title: title.trim(), url: new URL(url.trim()).href };
      const table = supabase.from('team_files');
      const write = original
        ? table.update(file).eq('title', original.title).eq('url', original.url)
        : table.insert(file);
      const { data, error: saveError } = await write.select('title').maybeSingle();
      if (saveError?.code === '23505') {
        setError('Υπάρχει ήδη σύνδεσμος με αυτόν τον τίτλο. Διάλεξε διαφορετικό τίτλο.');
        return;
      }
      if (saveError) throw saveError;
      if (!data) {
        setStale(true);
        setError('Ο σύνδεσμος έχει αλλάξει. Κλείσε τη φόρμα και άνοιξέ την ξανά από την ενημερωμένη λίστα.');
        return;
      }
      onSaved();
    } catch {
      setError('Ο σύνδεσμος δεν αποθηκεύτηκε. Δοκίμασε ξανά.');
    } finally {
      setPending(false);
    }
  }

  return (
    <CompanyFormDialog
      title={original ? 'Επεξεργασία συνδέσμου' : 'Νέος σύνδεσμος'}
      submitLabel="Αποθήκευση"
      submitDisabled={stale}
      pending={pending}
      onClose={stale ? onSaved : onClose}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextInput
        label="Τίτλος"
        required
        data-autofocus
        maxLength={150}
        value={title}
        onChange={(event) => setTitle(event.currentTarget.value)}
      />
      <TextInput
        label="Σύνδεσμος"
        type="url"
        required
        maxLength={4000}
        value={url}
        onChange={(event) => setUrl(event.currentTarget.value)}
      />
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
    </CompanyFormDialog>
  );
}
