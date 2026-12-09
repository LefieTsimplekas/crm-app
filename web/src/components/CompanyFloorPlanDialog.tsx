import { Button, Modal, Stack } from '@mantine/core';
import { useState } from 'react';
import { DemoFloorPlans } from '../demo/FloorPlans';
import { FloorPlansPage } from '../pages/FloorPlansPage';

export function CompanyFloorPlanDialog({ hall, onClose }: { hall: string; onClose: () => void }) {
  const [fullScreen, setFullScreen] = useState(false);

  return (
    <Modal
      opened
      onClose={onClose}
      title="Προβολή κάτοψης"
      size="90vw"
      fullScreen={fullScreen}
      zIndex={300}
      closeButtonProps={{ 'aria-label': 'Κλείσιμο κάτοψης' }}
    >
      <Stack align="stretch" gap="sm">
        <Button
          variant="default"
          size="xs"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => setFullScreen((current) => !current)}
        >
          {fullScreen ? 'Έξοδος από πλήρη οθόνη' : 'Πλήρης οθόνη'}
        </Button>
        {import.meta.env.MODE === 'demo' ? (
          <DemoFloorPlans viewerOnly />
        ) : (
          <FloorPlansPage viewerOnly initialHall={hall} />
        )}
      </Stack>
    </Modal>
  );
}
