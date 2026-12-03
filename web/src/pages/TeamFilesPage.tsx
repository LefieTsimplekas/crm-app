import { Anchor, Group, Paper, Stack, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { supabase } from '../data/supabase';

type TeamFile = { title: string; url: string };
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

export function TeamFilesPage() {
  const [state, setState] = useState<FilesState>(demo ? { status: 'ready', files: [] } : { status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (demo) return;
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.from('team_files').select('title, url').order('title');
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
      {state.status === 'loading' ? (
        <Loading label="Φόρτωση αρχείων ομάδας…" />
      ) : state.status !== 'ready' ? (
        <ErrorView
          message="Δεν φορτώθηκαν οι σύνδεσμοι των αρχείων."
          onRetry={() => {
            setState({ status: 'loading' });
            setAttempt((previous) => previous + 1);
          }}
        />
      ) : state.files.length ? (
        <Stack component="ul" gap="xs" m={0} p={0} style={{ listStyle: 'none' }}>
          {state.files.map(({ title, url }) => (
            <Paper key={title} component="li" withBorder p="sm">
              <Group justify="space-between">
                <strong>{title}</strong>
                <Anchor href={url} target="_blank" rel="noopener noreferrer" aria-label={`Άνοιγμα: ${title}`}>
                  Άνοιγμα
                </Anchor>
              </Group>
            </Paper>
          ))}
        </Stack>
      ) : (
        <Empty title="Δεν έχουν προστεθεί αρχεία ομάδας." />
      )}
    </Stack>
  );
}
