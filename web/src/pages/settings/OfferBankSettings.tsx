import { Button, Group, Paper, Stack, Text, Textarea, Title } from '@mantine/core';
import { useState } from 'react';
import { loadOfferBankDetails, saveOfferBankDetails } from '../../data/offerBankDetails';

export function OfferBankSettings({ userId }: { userId: string }) {
  const [details, setDetails] = useState(() => loadOfferBankDetails(userId));
  const [status, setStatus] = useState<'saved' | 'error'>();
  return (
    <Paper component="section" withBorder p="md">
      <Stack
        component="form"
        gap="sm"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            saveOfferBankDetails(userId, details.trim());
            setStatus('saved');
          } catch {
            setStatus('error');
          }
        }}
      >
        <Title order={2} size="h4">
          Τραπεζικά στοιχεία προσφορών
        </Title>
        <Textarea
          label="Προεπιλεγμένα τραπεζικά στοιχεία"
          description="Αποθηκεύονται για τον λογαριασμό σου σε αυτόν τον browser και συμπληρώνονται αυτόματα στις νέες προσφορές."
          minRows={3}
          autosize
          value={details}
          onChange={(event) => {
            setDetails(event.currentTarget.value);
            setStatus(undefined);
          }}
        />
        <Group gap="xs">
          <Button type="submit">Αποθήκευση στοιχείων</Button>
          {status === 'saved' && (
            <Text size="sm" role="status">
              Η προεπιλογή αποθηκεύτηκε.
            </Text>
          )}
          {status === 'error' && (
            <Text size="sm" c="red" role="alert">
              Η αποθήκευση στον browser απέτυχε.
            </Text>
          )}
        </Group>
      </Stack>
    </Paper>
  );
}
