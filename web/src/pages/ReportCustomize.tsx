import {
  Alert,
  Button,
  Checkbox,
  Group,
  NativeSelect,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useState } from 'react';
import { CompanyFormDialog } from '../components/CompanyFormDialog';
import {
  activityCards,
  reportTables,
  yearCards,
  type ReportMetric,
  type ReportPreferences,
} from '../domain/reportMetrics';
import { norm } from '../domain/text';

const blank: ReportMetric = {
  id: '',
  label: '',
  source: 'leads',
  calculation: 'count',
  grouping: 'total',
  hall: '',
  stage: '',
  type: '',
  exhibitorsOnly: false,
};

function choices(values: string[], selected: string) {
  return [{ value: '', label: 'Όλες οι τιμές' }, ...new Set([...values, selected].filter(Boolean))];
}

export function ReportCustomize({
  value,
  onSave,
  onClose,
  halls,
  stages,
  types,
}: {
  value: ReportPreferences;
  onSave: (value: ReportPreferences) => void;
  onClose: () => void;
  halls: string[];
  stages: string[];
  types: string[];
}) {
  const [draft, setDraft] = useState(value);
  const [editor, setEditor] = useState<ReportMetric>();
  const [error, setError] = useState('');
  const selections = [
    ['Δείκτες χρονιάς', yearCards],
    ['Δείκτες περιόδου', activityCards],
    ['Πίνακες', reportTables],
  ] as const;

  function toggle(id: string, visible: boolean) {
    setError('');
    setDraft({ ...draft, hidden: visible ? draft.hidden.filter((key) => key !== id) : [...draft.hidden, id] });
  }

  function storeMetric() {
    if (!editor) return;
    const label = editor.label.trim();
    if (!label) {
      setError('Γράψε ένα όνομα για τη μέτρηση.');
      return;
    }
    if (draft.metrics.some((metric) => metric.id !== editor.id && norm(metric.label) === norm(label))) {
      setError('Υπάρχει ήδη μέτρηση με αυτό το όνομα.');
      return;
    }
    const metric = { ...editor, id: editor.id || crypto.randomUUID(), label };
    setDraft({
      ...draft,
      metrics: editor.id
        ? draft.metrics.map((item) => (item.id === metric.id ? metric : item))
        : [...draft.metrics, metric],
    });
    setEditor(undefined);
    setError('');
  }

  return (
    <CompanyFormDialog
      title={editor ? (editor.id ? 'Επεξεργασία μέτρησης' : 'Νέα μέτρηση') : 'Προσαρμογή αναφοράς'}
      submitLabel={editor ? 'Καταχώριση μέτρησης' : 'Αποθήκευση επιλογών'}
      pending={false}
      onClose={() => {
        if (editor) {
          setEditor(undefined);
          setError('');
        } else onClose();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (editor) storeMetric();
        else onSave(draft);
      }}
    >
      {editor ? (
        <>
          <TextInput
            label="Όνομα μέτρησης"
            required
            maxLength={90}
            data-autofocus
            value={editor.label}
            onChange={(event) => setEditor({ ...editor, label: event.currentTarget.value })}
          />
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <NativeSelect
              label="Δεδομένα"
              value={editor.source}
              data={[
                { value: 'leads', label: 'Leads της επιλεγμένης χρονιάς' },
                { value: 'actions', label: 'Ενέργειες της επιλεγμένης περιόδου' },
              ]}
              onChange={(event) => {
                const source = event.currentTarget.value === 'leads' ? 'leads' : 'actions';
                setEditor({
                  ...editor,
                  source,
                  calculation: editor.calculation === 'sqm' ? 'count' : editor.calculation,
                });
              }}
            />
            <NativeSelect
              label="Υπολογισμός"
              value={editor.calculation}
              data={[
                { value: 'count', label: editor.source === 'leads' ? 'Πλήθος leads' : 'Πλήθος ενεργειών' },
                { value: 'companies', label: 'Πλήθος μοναδικών εταιρειών' },
                ...(editor.source === 'leads' ? [{ value: 'sqm', label: 'Άθροισμα τετραγωνικών' }] : []),
              ]}
              onChange={(event) => {
                const choice = event.currentTarget.value;
                setEditor({ ...editor, calculation: choice === 'companies' || choice === 'sqm' ? choice : 'count' });
              }}
            />
            <NativeSelect
              label="Ομαδοποίηση"
              value={editor.grouping}
              data={[
                { value: 'total', label: 'Μόνο σύνολο' },
                { value: 'handler', label: 'Ανά χειριστή' },
              ]}
              onChange={(event) =>
                setEditor({ ...editor, grouping: event.currentTarget.value === 'handler' ? 'handler' : 'total' })
              }
            />
            {editor.source === 'leads' ? (
              <>
                <NativeSelect
                  label="Περίπτερο"
                  value={editor.hall}
                  data={choices(halls, editor.hall)}
                  onChange={(event) => setEditor({ ...editor, hall: event.currentTarget.value })}
                />
                <NativeSelect
                  label="Πορεία ενδιαφέροντος"
                  value={editor.exhibitorsOnly ? '' : editor.stage}
                  disabled={editor.exhibitorsOnly}
                  data={choices(stages, editor.stage)}
                  onChange={(event) => setEditor({ ...editor, stage: event.currentTarget.value })}
                />
                <Checkbox
                  label="Μόνο επιβεβαιωμένοι εκθέτες"
                  checked={editor.exhibitorsOnly}
                  onChange={(event) => setEditor({ ...editor, exhibitorsOnly: event.currentTarget.checked, stage: '' })}
                />
              </>
            ) : (
              <NativeSelect
                label="Τύπος ενέργειας"
                value={editor.type}
                data={choices(types, editor.type)}
                onChange={(event) => setEditor({ ...editor, type: event.currentTarget.value })}
              />
            )}
          </SimpleGrid>
        </>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            Οι ίδιες επιλογές ισχύουν για την οθόνη, την εκτύπωση και το PDF κοινοποίησης.
          </Text>
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            {selections.map(([title, options]) => (
              <Stack gap="xs" key={title}>
                <Title order={3} size="h5">
                  {title}
                </Title>
                {Object.entries(options).map(([id, label]) => (
                  <Checkbox
                    key={id}
                    label={label}
                    checked={!draft.hidden.includes(id)}
                    onChange={(event) => toggle(id, event.currentTarget.checked)}
                  />
                ))}
              </Stack>
            ))}
          </SimpleGrid>
          <Group justify="space-between">
            <Title order={3} size="h5">
              Δικές μου μετρήσεις
            </Title>
            <Button variant="default" onClick={() => setEditor(blank)}>
              Νέα μέτρηση
            </Button>
          </Group>
          {draft.metrics.map((metric) => (
            <Paper key={metric.id} withBorder p="xs">
              <Group justify="space-between" gap="xs">
                <Checkbox
                  label={metric.label}
                  checked={!draft.hidden.includes(metric.id)}
                  onChange={(event) => toggle(metric.id, event.currentTarget.checked)}
                />
                <Group gap={4}>
                  <Button
                    variant="subtle"
                    size="compact-xs"
                    aria-label={`Επεξεργασία ${metric.label}`}
                    onClick={() => setEditor(metric)}
                  >
                    Επεξεργασία
                  </Button>
                  <Button
                    variant="subtle"
                    size="compact-xs"
                    color="red"
                    aria-label={`Αφαίρεση ${metric.label}`}
                    onClick={() =>
                      setDraft({
                        metrics: draft.metrics.filter((item) => item.id !== metric.id),
                        hidden: draft.hidden.filter((id) => id !== metric.id),
                      })
                    }
                  >
                    Αφαίρεση
                  </Button>
                </Group>
              </Group>
            </Paper>
          ))}
          <Button variant="subtle" size="compact-xs" onClick={() => setDraft({ ...draft, hidden: [] })}>
            Εμφάνιση όλων
          </Button>
        </>
      )}
      {error && (
        <Alert role="alert" color="red">
          {error}
        </Alert>
      )}
    </CompanyFormDialog>
  );
}
