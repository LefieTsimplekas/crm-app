import { Alert, Button, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { supabase } from '../data/supabase';
import classes from './FloorPlansPage.module.css';

type Plan = { status: 'loading' | 'unavailable' } | { status: 'ready'; url: string };

export function FloorPlansPage() {
  const [revision, setRevision] = useState(0);
  const [plan, setPlan] = useState<Plan>({ status: 'loading' });

  useEffect(() => {
    let stopped = false;
    let objectUrl: string | undefined;

    async function loadPlan() {
      try {
        const { data, error } = await supabase.storage.from('crm-floor-plans').download('hall-13.pdf');
        if (stopped) return;
        if (error || !data) {
          setPlan({ status: 'unavailable' });
          return;
        }
        objectUrl = URL.createObjectURL(data);
        setPlan({ status: 'ready', url: objectUrl });
      } catch {
        if (!stopped) setPlan({ status: 'unavailable' });
      }
    }

    void loadPlan();
    return () => {
      stopped = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [revision]);

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={2}>Κατόψεις</Title>
        <Button
          variant="default"
          disabled={plan.status === 'loading'}
          onClick={() => {
            setPlan({ status: 'loading' });
            setRevision((previous) => previous + 1);
          }}
        >
          Ανανέωση κάτοψης
        </Button>
      </Group>
      {plan.status === 'loading' && <Loader aria-label="Φόρτωση κάτοψης" />}
      {plan.status === 'unavailable' && (
        <Alert title="Η κάτοψη δεν είναι διαθέσιμη">
          Έλεγξε με τον διαχειριστή αν έχει ολοκληρωθεί ο πρώτος συγχρονισμός και αν ο λογαριασμός σου έχει πρόσβαση.
        </Alert>
      )}
      {plan.status === 'ready' && (
        <>
          <Text fw={600}>Hall 13</Text>
          <iframe className={classes.viewer} src={plan.url} title="Κάτοψη Hall 13 (PDF)" />
        </>
      )}
    </Stack>
  );
}
