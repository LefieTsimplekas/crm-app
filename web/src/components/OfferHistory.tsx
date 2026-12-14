import { Alert, Badge, Button, Group, Loader, Modal, Paper, Stack, Text } from '@mantine/core';
import { useEffect, useState } from 'react';
import { supabase } from '../data/supabase';
import { offerSpaceLabels } from '../domain/offer';
import type { OfferVersion } from '../domain/offerVersions';

const euros = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' });
const date = new Intl.DateTimeFormat('el-GR', { dateStyle: 'medium', timeStyle: 'short' });
const pageSize = 25;

export function OfferHistory({
  leadId,
  year,
  onClose,
  onCopy,
}: {
  leadId: number;
  year: number;
  onClose: () => void;
  onCopy?: (version: OfferVersion) => void;
}) {
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ page: number; retry: number; rows: OfferVersion[] | null }>();
  const rows = result?.page === page && result.retry === retry ? result.rows : undefined;

  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('offer_versions')
          .select('id, created_at, amount, snapshot')
          .eq('lead_id', leadId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(page * pageSize, (page + 1) * pageSize)
          .abortSignal(abort.signal);
        if (!abort.signal.aborted) setResult({ page, retry, rows: error ? null : (data ?? []) });
      } catch {
        if (!abort.signal.aborted) setResult({ page, retry, rows: null });
      }
    })();
    return () => abort.abort();
  }, [leadId, page, retry]);

  return (
    <Modal
      opened
      title={`Ιστορικό προσφορών · ${year}`}
      onClose={onClose}
      size="lg"
      zIndex={300}
      closeButtonProps={{ 'aria-label': 'Κλείσιμο ιστορικού προσφορών' }}
    >
      <Stack gap="sm">
        {rows === undefined && <Loader size="sm" aria-label="Φόρτωση ιστορικού προσφορών" />}
        {rows === null && (
          <Alert color="red" role="alert">
            Το ιστορικό προσφορών δεν φορτώθηκε.
            <Button size="compact-sm" variant="subtle" onClick={() => setRetry(retry + 1)}>
              Επανάληψη
            </Button>
          </Alert>
        )}
        {rows?.length === 0 && <Text c="dimmed">Δεν υπάρχουν αποθηκευμένες προσφορές σε αυτή τη σελίδα.</Text>}
        {rows?.slice(0, pageSize).map((version) => {
          const spaces = offerSpaceLabels(version.snapshot);
          return (
            <Paper withBorder p="sm" key={version.id}>
              <Group justify="space-between">
                <div>
                  <Text fw={600}>{version.snapshot.company}</Text>
                  <Text size="sm">
                    {[version.snapshot.hall, version.snapshot.stand].filter(Boolean).join(' · ') ||
                      'Χωρίς περίπτερο / stand'}
                    {' · '}
                    {euros.format(version.amount)} χωρίς ΦΠΑ
                  </Text>
                  {spaces.length > 0 && (
                    <Group gap={4} mt={4}>
                      {spaces.map((space) => (
                        <Badge key={space} variant="light" radius="sm" tt="none" fw={600}>
                          {space}
                        </Badge>
                      ))}
                    </Group>
                  )}
                  <Text size="sm" c="dimmed" mt={4}>
                    {date.format(new Date(version.created_at))}
                    {' · '}
                    {version.snapshot.subsidizedSqm === undefined ? 'Κανονική' : 'Επιδοτούμενη'}
                  </Text>
                </div>
                {onCopy && (
                  <Button variant="light" size="compact-sm" onClick={() => onCopy(version)}>
                    Άνοιγμα ως νέα έκδοση
                  </Button>
                )}
              </Group>
            </Paper>
          );
        })}
        {(page > 0 || (rows?.length ?? 0) > pageSize) && (
          <Group>
            <Button variant="default" disabled={page === 0 || rows === undefined} onClick={() => setPage(page - 1)}>
              Νεότερες
            </Button>
            <Button variant="default" disabled={(rows?.length ?? 0) <= pageSize} onClick={() => setPage(page + 1)}>
              Παλαιότερες
            </Button>
          </Group>
        )}
      </Stack>
    </Modal>
  );
}
