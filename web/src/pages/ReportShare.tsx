import { Alert, Anchor, Button, Group, Modal, Stack, Text } from '@mantine/core';
import { useState, type RefObject } from 'react';
import { createReportPdf } from './reportPdf';

const demo = import.meta.env.MODE === 'demo';

export function ReportShare({ report, title }: { report: RefObject<HTMLElement | null>; title: string }) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  async function prepare() {
    if (!report.current || busy) return;
    setError('');
    setBusy(true);
    try {
      const pdf = await createReportPdf(report.current, title);
      setCanShare(!demo && typeof navigator.share === 'function' && navigator.canShare?.({ files: [pdf] }) === true);
      setFile(pdf);
    } catch {
      setError('Το PDF δεν δημιουργήθηκε. Δοκίμασε ξανά ή χρησιμοποίησε την εκτύπωση.');
    } finally {
      setBusy(false);
    }
  }

  async function share(pdf: File) {
    setError('');
    setSharing(true);
    try {
      await navigator.share({ title: pdf.name.replace(/\.pdf$/, ''), files: [pdf] });
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) {
        setError('Η κοινοποίηση δεν άνοιξε. Μπορείς να κατεβάσεις το PDF και να το επισυνάψεις στο email.');
      }
    } finally {
      setSharing(false);
    }
  }

  function download(pdf: File) {
    const url = URL.createObjectURL(pdf);
    const link = document.createElement('a');
    link.href = url;
    link.download = pdf.name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  return (
    <>
      <Button variant="default" loading={busy} onClick={() => void prepare()}>
        {demo ? 'Δημιουργία PDF' : 'Κοινοποίηση αναφοράς'}
      </Button>
      {!file && error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
      {file && (
        <Modal
          opened
          title={demo ? 'Δοκιμαστική αναφορά PDF' : 'Κοινοποίηση αναφοράς'}
          centered
          closeButtonProps={{ 'aria-label': 'Κλείσιμο κοινοποίησης' }}
          onClose={() => {
            setError('');
            setFile(undefined);
          }}
        >
          <Stack>
            <Text size="sm">{file.name}</Text>
            {!demo && (
              <Text size="sm" c="dimmed">
                {canShare
                  ? 'Διάλεξε Outlook ή άλλη εφαρμογή email από το μενού κοινοποίησης. Συμπλήρωσε τον παραλήπτη εκεί.'
                  : 'Η συσκευή δεν προσφέρει κοινοποίηση αρχείων από τον browser. Κατέβασε το PDF και επισύναψέ το στο email.'}
              </Text>
            )}
            {error && (
              <Alert color="red" role="alert">
                {error}
              </Alert>
            )}
            <Group gap="xs">
              {canShare && (
                <Button loading={sharing} onClick={() => void share(file)}>
                  Άνοιγμα κοινοποίησης
                </Button>
              )}
              <Button variant={canShare ? 'default' : 'filled'} onClick={() => download(file)}>
                Λήψη PDF
              </Button>
              {!demo && (
                <Anchor size="sm" href={`mailto:?subject=${encodeURIComponent(file.name.replace(/\.pdf$/, ''))}`}>
                  Άνοιγμα email
                </Anchor>
              )}
            </Group>
          </Stack>
        </Modal>
      )}
    </>
  );
}
