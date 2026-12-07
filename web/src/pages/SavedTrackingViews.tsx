import { ActionIcon, Alert, Button, Group, TextInput } from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import { useState } from 'react';
import { CompanyFormDialog } from '../components/CompanyFormDialog';
import { usePref } from '../data/prefs';
import type { TrackingView } from '../domain/tracking';
import { norm } from '../domain/text';

const empty: TrackingView[] = [];

export function SavedTrackingViews({
  current,
  onApply,
}: {
  current: Omit<TrackingView, 'name'>;
  onApply: (view: TrackingView) => void;
}) {
  const [views, setViews] = usePref('trackingViews', empty);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  return (
    <>
      <Group gap="xs" aria-label="Αποθηκευμένες προβολές" role="group">
        {views.map((view) => (
          <Group key={view.name} gap={2} wrap="nowrap">
            <Button size="compact-sm" variant="default" onClick={() => onApply(view)}>
              {view.name}
            </Button>
            <ActionIcon
              size="sm"
              variant="subtle"
              aria-label={`Αφαίρεση προβολής ${view.name}`}
              onClick={() => setViews(views.filter((item) => item.name !== view.name))}
            >
              <IconX size={14} />
            </ActionIcon>
          </Group>
        ))}
        <Button
          size="compact-sm"
          variant="light"
          onClick={() => {
            setAdding(true);
            setName('');
            setError('');
          }}
        >
          Αποθήκευση προβολής
        </Button>
      </Group>
      {adding && (
        <CompanyFormDialog
          title="Αποθήκευση προβολής"
          submitLabel="Αποθήκευση"
          pending={false}
          onClose={() => setAdding(false)}
          onSubmit={(event) => {
            event.preventDefault();
            const title = name.trim();
            if (!title) return;
            if (views.some((view) => norm(view.name) === norm(title))) {
              setError('Υπάρχει ήδη προβολή με αυτό το όνομα.');
              return;
            }
            setViews([...views, { ...current, name: title }]);
            setAdding(false);
          }}
        >
          <TextInput
            label="Όνομα προβολής"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            maxLength={70}
            required
            data-autofocus
          />
          {error && (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          )}
        </CompanyFormDialog>
      )}
    </>
  );
}
