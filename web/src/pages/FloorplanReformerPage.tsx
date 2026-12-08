import { Anchor, Group, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { Loading } from '../components/StateViews';
import classes from './FloorplanReformerPage.module.css';

const reformerUrl = 'https://lefietsimplekas.github.io/exhib-floorplan-reformer/';

export function FloorplanReformerPage({ active }: { active: boolean }) {
  const [opened, setOpened] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Keep the frame alive on tab changes so unsaved edits stay in the current session.
  if (active && !opened) setOpened(true);
  if (!opened) return null;

  return (
    <div hidden={!active}>
      <Stack gap="xs">
        <Group align="baseline" justify="space-between" gap="xs">
          <Text size="sm" c="dimmed">
            Για να συνεχίσεις αργότερα, εξήγαγε πρώτα την εργασία σου. Η αυτόματη αποθήκευση είναι διαθέσιμη στην
            αυτόνομη εφαρμογή.
          </Text>
          <Anchor href={reformerUrl} target="_blank" rel="noopener noreferrer" size="sm">
            Άνοιγμα σε νέα καρτέλα
          </Anchor>
        </Group>
        {!loaded && <Loading />}
        <iframe
          className={classes.frame}
          title="Επεξεργασία κάτοψης"
          src={reformerUrl}
          sandbox="allow-scripts allow-downloads"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
        />
      </Stack>
    </div>
  );
}
