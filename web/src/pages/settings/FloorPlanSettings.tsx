import { Alert, Button, Group, Loader, Modal, Paper, Stack, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { loadFloorPlanAccess, type Hall13State } from '../../data/floorPlans';
import { supabase } from '../../data/supabase';

type Access = Awaited<ReturnType<typeof loadFloorPlanAccess>>;
type Item = { id: string; title: string; state: Hall13State; synced: boolean };

export function FloorPlanSettings() {
  const [access, setAccess] = useState<Access>();
  const [confirm, setConfirm] = useState<Item>();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stopped = false;
    void loadFloorPlanAccess()
      .then((data) => {
        if (!stopped) setAccess(data);
      })
      .catch(() => {
        if (!stopped) setError('Δεν φορτώθηκαν οι ρυθμίσεις κατόψεων.');
      });
    return () => {
      stopped = true;
    };
  }, [revision]);

  async function change(item: Item, state: Hall13State) {
    setBusy(true);
    setError('');
    try {
      const operation =
        item.id === 'hall13'
          ? supabase.from('floor_plan_hall13').update({ state }).eq('id', 1)
          : supabase
              .from('floor_plan_files')
              .update({
                published: state === 'visible',
                archived_at: state === 'archived' ? new Date().toISOString() : null,
              })
              .eq('id', item.id);
      const { error, data } = await operation.select('id').maybeSingle();
      if (error || !data) throw error ?? new Error();
      setConfirm(undefined);
      setRevision((previous) => previous + 1);
    } catch {
      setError('Η αλλαγή δεν αποθηκεύτηκε. Δοκίμασε ξανά.');
    } finally {
      setBusy(false);
    }
  }

  if (access && !access.canManage) return null;
  const items: Item[] = [
    { id: 'hall13', title: 'Hall 13', state: access?.legacy ?? 'visible', synced: true },
    ...(access?.entries ?? []).map((row): Item => ({
      id: row.id,
      title: row.title,
      state: row.archived_at ? 'archived' : row.published ? 'visible' : 'hidden',
      synced: Boolean(row.synced_at),
    })),
  ];

  return (
    <Paper component="section" p="md" withBorder>
      <Stack gap="sm">
        <Title order={2} size="h4">
          Διαχείριση κατόψεων
        </Title>
        {error && (
          <Alert role="alert" color="red">
            {error}
          </Alert>
        )}
        {!access && !error && <Loader aria-label="Φόρτωση ρυθμίσεων κατόψεων" />}
        {access?.needsSetup && <Alert>Χρειάζεται να εκτελεστεί το floor_plan_management.sql στο Supabase.</Alert>}
        {access &&
          !access.needsSetup &&
          items.map((item) => (
            <Group key={item.id} justify="space-between" gap="xs">
              <div>
                <Text fw={600}>{item.title}</Text>
                <Text size="xs" c="dimmed">
                  {item.state === 'archived'
                    ? 'Αφαιρεμένη'
                    : item.state === 'visible'
                      ? 'Ορατή στους εγκεκριμένους χρήστες'
                      : item.synced
                        ? 'Κρυφή'
                        : 'Σε αναμονή συγχρονισμού'}
                </Text>
              </div>
              <Group gap="xs">
                {item.state === 'archived' ? (
                  <Button
                    size="compact-sm"
                    variant="default"
                    disabled={busy}
                    onClick={() => void change(item, 'hidden')}
                  >
                    Επαναφορά ως κρυφή
                  </Button>
                ) : (
                  <>
                    <Button
                      size="compact-sm"
                      variant="default"
                      disabled={busy || (item.state === 'hidden' && !item.synced)}
                      onClick={() => void change(item, item.state === 'visible' ? 'hidden' : 'visible')}
                    >
                      {item.state === 'visible' ? 'Απόκρυψη' : 'Εμφάνιση'}
                    </Button>
                    <Button
                      size="compact-sm"
                      color="red"
                      variant="subtle"
                      disabled={busy}
                      onClick={() => setConfirm(item)}
                    >
                      Αφαίρεση
                    </Button>
                  </>
                )}
              </Group>
            </Group>
          ))}
      </Stack>
      {confirm && (
        <Modal
          opened
          centered
          title="Αφαίρεση κάτοψης"
          onClose={() => {
            if (!busy) setConfirm(undefined);
          }}
        >
          <Stack gap="sm">
            <Text>
              Η κάτοψη «{confirm.title}» θα αφαιρεθεί από την καρτέλα. Μπορείς να την επαναφέρεις από τις Ρυθμίσεις.
            </Text>
            {error && (
              <Alert role="alert" color="red">
                {error}
              </Alert>
            )}
            <Group justify="flex-end">
              <Button variant="default" disabled={busy} onClick={() => setConfirm(undefined)}>
                Άκυρο
              </Button>
              <Button color="red" loading={busy} onClick={() => void change(confirm, 'archived')}>
                Αφαίρεση
              </Button>
            </Group>
          </Stack>
        </Modal>
      )}
    </Paper>
  );
}
