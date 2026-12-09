import {
  Alert,
  Anchor,
  Button,
  Group,
  Loader,
  NativeSelect,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useEffect, useState } from 'react';
import { loadFloorPlanAccess } from '../data/floorPlans';
import { supabase } from '../data/supabase';
import { floorPlanForHall } from '../domain/floorPlans';
import classes from './FloorPlansPage.module.css';

type Plan = { status: 'loading' | 'unavailable' } | { status: 'ready'; url: string; object: string };

const bucket = 'crm-floor-plans';

function fileNameFromLink(link: string) {
  try {
    const url = new URL(link.trim());
    if (url.origin !== 'https://tifhelexpo-my.sharepoint.com' || url.username || url.password) return null;
    const name = decodeURIComponent(url.pathname.split('/').at(-1) ?? '');
    return /\.pdf$/i.test(name) ? name : '';
  } catch {
    return null;
  }
}

export function FloorPlansPage({
  viewerOnly = false,
  initialHall = '',
}: {
  viewerOnly?: boolean;
  initialHall?: string;
}) {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof loadFloorPlanAccess>>>();
  const [showHidden, setShowHidden] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState('');
  const [fileName, setFileName] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const [plan, setPlan] = useState<Plan>({ status: 'loading' });

  const canManage = !viewerOnly && (access?.canManage ?? false);
  const legacy = access?.legacy;
  const listed = (access?.entries ?? []).filter(
    (row) => !row.archived_at && (row.published || (canManage && showHidden)),
  );
  const choices = [
    ...(legacy === 'visible' || (legacy === 'hidden' && canManage && showHidden)
      ? [{ value: 'hall13', label: legacy === 'hidden' ? 'Hall 13 (κρυφή)' : 'Hall 13' }]
      : []),
    ...listed.map((item) => ({
      value: item.id,
      label: item.title + (item.published ? '' : ' (κρυφή)'),
      fileName: item.file_name,
    })),
  ];
  const fallback = viewerOnly ? floorPlanForHall(initialHall, choices) : choices[0]?.value;
  const active = choices.some((item) => item.value === selected) || selected === '' ? selected : fallback;
  const entry = listed.find((item) => item.id === active);
  const object = active === 'hall13' ? 'hall-13.pdf' : entry?.synced_at ? 'catalog/' + entry.id + '.pdf' : '';

  useEffect(() => {
    let stopped = false;
    void loadFloorPlanAccess()
      .then((data) => {
        if (!stopped) {
          setAccess(data);
          if (viewerOnly) setMessage('');
        }
      })
      .catch(() => {
        if (!stopped) setMessage('Δεν φορτώθηκε ο κατάλογος κατόψεων.');
      });
    return () => {
      stopped = true;
    };
  }, [revision, viewerOnly]);

  useEffect(() => {
    let stopped = false;
    let objectUrl: string | undefined;

    async function loadPlan() {
      if (!object) return;
      try {
        const { data, error } = await supabase.storage.from(bucket).download(object);
        if (stopped) return;
        if (error || !data) {
          setPlan({ status: 'unavailable' });
          return;
        }
        objectUrl = URL.createObjectURL(data);
        setPlan({ status: 'ready', url: objectUrl, object });
      } catch {
        if (!stopped) setPlan({ status: 'unavailable' });
      }
    }

    void loadPlan();
    return () => {
      stopped = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [object, revision]);

  function refresh() {
    setPlan({ status: 'loading' });
    setRevision((previous) => previous + 1);
  }

  async function saveEntry() {
    const linkedName = fileNameFromLink(link);
    const name = linkedName || fileName.trim();
    if (
      linkedName === null ||
      name.length > 200 ||
      !/^[^\\/:*?"<>|]+\.pdf$/i.test(name) ||
      name.toLowerCase() === 'hall 13.pdf'
    ) {
      setMessage('Βάλε εταιρικό σύνδεσμο και το ακριβές όνομα του PDF. Το Hall 13 υπάρχει ήδη.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const { data, error } = await supabase
        .from('floor_plan_files')
        .insert({ title: title.trim() || name.slice(0, -4).slice(0, 100), file_name: name })
        .select('id')
        .single();
      if (error || !data) {
        setMessage('Η κάτοψη δεν καταχωρίστηκε. Έλεγξε το όνομα και αν υπάρχει ήδη στη λίστα.');
        return;
      }
      setShowHidden(true);
      setSelected(String(data.id));
      setAdding(false);
      setLink('');
      setFileName('');
      setTitle('');
      refresh();
    } catch {
      setMessage('Η καταχώριση δεν ολοκληρώθηκε.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        {!viewerOnly && <Title order={2}>Κατόψεις</Title>}
        <Group>
          {canManage && (
            <Button variant="default" onClick={() => setAdding((previous) => !previous)}>
              Προσθήκη από OneDrive
            </Button>
          )}
          <Button variant="default" size={viewerOnly ? 'xs' : undefined} onClick={refresh}>
            Ανανέωση κάτοψης
          </Button>
        </Group>
      </Group>
      {adding && canManage && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!saving) void saveEntry();
          }}
        >
          <Stack gap="xs" maw={680}>
            <TextInput
              label="Σύνδεσμος PDF από OneDrive"
              type="url"
              required
              value={link}
              onChange={(event) => setLink(event.currentTarget.value)}
            />
            {fileNameFromLink(link) === '' && (
              <TextInput
                label="Ακριβές όνομα PDF στον φάκελο"
                required
                value={fileName}
                onChange={(event) => setFileName(event.currentTarget.value)}
              />
            )}
            <TextInput
              label="Τίτλος κάτοψης (προαιρετικό)"
              maxLength={100}
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
            />
            <Group>
              <Button type="submit" loading={saving}>
                Καταχώριση για συγχρονισμό
              </Button>
            </Group>
          </Stack>
        </form>
      )}
      {viewerOnly && !access && !message && <Loader aria-label="Φόρτωση καταλόγου κατόψεων" />}
      {message && <Alert role="alert">{message}</Alert>}
      {canManage && (
        <Switch
          label="Προεπισκόπηση κρυφών κατόψεων"
          checked={showHidden}
          onChange={(event) => {
            setShowHidden(event.currentTarget.checked);
            setPlan({ status: 'loading' });
            setRevision((previous) => previous + 1);
          }}
        />
      )}
      {choices.length > 0 && (
        <NativeSelect
          label="Επιλογή κάτοψης"
          value={active}
          onChange={(event) => {
            setSelected(event.currentTarget.value);
            if (viewerOnly) setPlan({ status: 'loading' });
            else refresh();
          }}
          data={viewerOnly ? [{ value: '', label: 'Διάλεξε κάτοψη' }, ...choices] : choices}
        />
      )}
      {access && !choices.length && <Alert>Δεν υπάρχουν διαθέσιμες κατόψεις για τον λογαριασμό σου.</Alert>}
      {entry && !object && <Alert title="Σε αναμονή συγχρονισμού">{entry.file_name}</Alert>}
      {object && plan.status === 'loading' && <Loader aria-label="Φόρτωση κάτοψης" />}
      {object && plan.status === 'unavailable' && (
        <Alert title="Η κάτοψη δεν είναι διαθέσιμη">
          Έλεγξε με τον διαχειριστή αν έχει ολοκληρωθεί ο πρώτος συγχρονισμός και αν ο λογαριασμός σου έχει πρόσβαση.
        </Alert>
      )}
      {object && plan.status === 'ready' && plan.object === object && (
        <>
          <Group justify="space-between">
            <Text fw={600}>{entry?.title ?? 'Hall 13'}</Text>
            {viewerOnly && (
              <Anchor href={plan.url} target="_blank" rel="noopener noreferrer" size="sm">
                Άνοιγμα PDF
              </Anchor>
            )}
          </Group>
          <iframe className={classes.viewer} src={plan.url} title={entry?.title ?? 'Κάτοψη Hall 13 (PDF)'} />
        </>
      )}
    </Stack>
  );
}
