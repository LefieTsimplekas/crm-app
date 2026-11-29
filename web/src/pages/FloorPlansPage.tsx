import { Alert, Button, Group, Loader, NativeSelect, Stack, Text, TextInput, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { supabase } from '../data/supabase';
import classes from './FloorPlansPage.module.css';

type Plan = { status: 'loading' | 'unavailable' } | { status: 'ready'; url: string; object: string };

type Entry = {
  id: string;
  title: string;
  file_name: string;
  published: boolean;
  synced_at: string | null;
};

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

export function FloorPlansPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [selected, setSelected] = useState('');
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState('');
  const [fileName, setFileName] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const [plan, setPlan] = useState<Plan>({ status: 'loading' });

  const entry = entries.find((item) => item.id === selected);
  const object = !selected ? 'hall-13.pdf' : entry?.synced_at ? 'catalog/' + entry.id + '.pdf' : '';

  useEffect(() => {
    let stopped = false;
    void Promise.all([
      supabase.from('floor_plan_files').select('id, title, file_name, published, synced_at').order('title'),
      supabase.from('floor_plan_managers').select('user_id').limit(1).maybeSingle(),
    ]).then(([catalog, manager]) => {
      if (stopped) return;
      setEntries((catalog.data ?? []) as Entry[]);
      setCanManage(Boolean(manager.data));
    });
    return () => {
      stopped = true;
    };
  }, [revision]);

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

  async function setPublished(current: Entry) {
    setSaving(true);
    setMessage('');
    try {
      const { data, error } = await supabase
        .from('floor_plan_files')
        .update({ published: !current.published })
        .eq('id', current.id)
        .select('id')
        .maybeSingle();
      if (error || !data) setMessage('Η αλλαγή ορατότητας δεν αποθηκεύτηκε.');
      else refresh();
    } catch {
      setMessage('Η αλλαγή ορατότητας δεν αποθηκεύτηκε.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={2}>Κατόψεις</Title>
        <Group>
          {canManage && (
            <Button variant="default" onClick={() => setAdding((previous) => !previous)}>
              Προσθήκη από OneDrive
            </Button>
          )}
          <Button variant="default" onClick={refresh}>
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
      {message && <Alert role="alert">{message}</Alert>}
      <NativeSelect
        label="Επιλογή κάτοψης"
        value={selected}
        onChange={(event) => {
          setSelected(event.currentTarget.value);
          setPlan({ status: 'loading' });
          setRevision((previous) => previous + 1);
        }}
        data={[
          { value: '', label: 'Hall 13' },
          ...entries.map((item) => ({
            value: item.id,
            label: item.title + (item.published ? '' : ' (κρυφή)'),
          })),
        ]}
      />
      {canManage && entry && (
        <Group>
          <Button
            variant="default"
            disabled={!entry.synced_at}
            loading={saving}
            onClick={() => void setPublished(entry)}
          >
            {entry.published ? 'Απόκρυψη από χρήστες' : 'Εμφάνιση στους εγκεκριμένους χρήστες'}
          </Button>
        </Group>
      )}
      {!object && <Alert title="Σε αναμονή συγχρονισμού">{entry?.file_name}</Alert>}
      {object && plan.status === 'loading' && <Loader aria-label="Φόρτωση κάτοψης" />}
      {object && plan.status === 'unavailable' && (
        <Alert title="Η κάτοψη δεν είναι διαθέσιμη">
          Έλεγξε με τον διαχειριστή αν έχει ολοκληρωθεί ο πρώτος συγχρονισμός και αν ο λογαριασμός σου έχει πρόσβαση.
        </Alert>
      )}
      {object && plan.status === 'ready' && plan.object === object && (
        <>
          <Text fw={600}>{entry?.title ?? 'Hall 13'}</Text>
          <iframe className={classes.viewer} src={plan.url} title={entry?.title ?? 'Κάτοψη Hall 13 (PDF)'} />
        </>
      )}
    </Stack>
  );
}
