import { ActionIcon, Alert, Button, Group, Select, TextInput } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { CompanyFormDialog } from '../components/CompanyFormDialog';
import { usePref } from '../data/prefs';
import type { TrackingView } from '../domain/tracking';
import { norm } from '../domain/text';

const empty: TrackingView[] = [];

function viewSettings(view: Omit<TrackingView, 'name'>) {
  return JSON.stringify([
    view.year,
    view.handler,
    view.status,
    view.stage,
    view.query,
    view.hall ?? '',
    view.missingAmount ?? false,
    view.withoutNextYearLead ?? false,
    view.columns,
    Object.entries(view.columnValues)
      .filter(([, values]) => values.length > 0)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, values]) => [key, [...values].sort()]),
  ]);
}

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
  const [selectedName, setSelectedName] = useState('');
  const [error, setError] = useState('');
  const settings = viewSettings(current);
  const matches = views.filter((view) => viewSettings(view) === settings);
  const active = matches.find((view) => view.name === selectedName) ?? matches[0];

  return (
    <>
      <Group gap="xs" align="flex-end">
        <Select
          label="Αποθηκευμένες προβολές"
          placeholder={views.length ? 'Επιλογή προβολής' : 'Καμία προβολή ακόμη'}
          value={active?.name ?? null}
          data={views.map((view) => view.name)}
          onChange={(key) => {
            const view = views.find((item) => item.name === key);
            if (view) {
              setSelectedName(view.name);
              onApply(view);
            }
          }}
          disabled={!views.length}
        />
        {active && (
          <ActionIcon
            size="input-sm"
            variant="default"
            aria-label={`Αφαίρεση προβολής ${active.name}`}
            onClick={() => setViews(views.filter((view) => view.name !== active.name))}
          >
            <IconTrash size={16} />
          </ActionIcon>
        )}
        <Button
          size="sm"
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
            setSelectedName(title);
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
