import { Alert, Button, Group, Modal, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { supabase } from '../data/supabase';
import { createReportPdf } from './reportPdf';

const maxPdfBytes = 5 * 1024 * 1024;
const deliveryUnknown =
  'Η αποστολή δεν επιβεβαιώθηκε. Μπορείς να ξαναδοκιμάσεις από την ίδια φόρμα με τα ίδια στοιχεία.';

const errors: Record<string, string> = {
  not_authenticated: 'Η σύνδεσή σου έληξε. Συνδέσου ξανά στο CRM.',
  sender_not_allowed: 'Χρειάζεται επιβεβαιωμένο εταιρικό email στον λογαριασμό σου στο CRM.',
  not_configured: 'Η αποστολή email χρειάζεται ενεργοποίηση από τον διαχειριστή.',
  pdf_too_large: 'Το PDF ξεπερνά τα 5 MB. Δοκίμασε μικρότερη περίοδο ή λιγότερες μετρήσεις.',
  invalid_input: 'Έλεγξε τον παραλήπτη, το θέμα και το μήνυμα.',
  rate_limited: 'Έφτασες το όριο προσπαθειών αποστολής για αυτή την ώρα.',
  provider_error: 'Η υπηρεσία email απέρριψε την αποστολή. Ενημέρωσε τον διαχειριστή.',
  unknown_delivery: deliveryUnknown,
  gmail_connection_failed: 'Η σύνδεση με το Gmail απέτυχε. Ζήτησε από τον διαχειριστή να ελέγξει την εξουσιοδότηση.',
  gmail_reauthorization_required:
    'Η εξουσιοδότηση Gmail χρειάζεται ανανέωση. Ο διαχειριστής πρέπει να συνδέσει ξανά το Gmail αποστολής.',
  gmail_client_configuration:
    'Το Gmail απέρριψε τις ρυθμίσεις OAuth. Ο διαχειριστής πρέπει να ελέγξει το Client ID και το Client Secret.',
  gmail_temporarily_unavailable: 'Η σύνδεση με το Gmail δεν ήταν διαθέσιμη. Δοκίμασε ξανά σε λίγο από την ίδια φόρμα.',
  read_only: 'Ο λογαριασμός σου έχει πρόσβαση μόνο για ανάγνωση.',
  access_unavailable: 'Ο έλεγχος δικαιωμάτων απέτυχε. Δοκίμασε ξανά σε λίγο.',
  delivery_unconfirmed: 'Η αποστολή μέσω Gmail δεν επιβεβαιώθηκε. Έλεγξε τα Απεσταλμένα στο Gmail πριν στείλεις ξανά.',
};

function encodePdf(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = typeof reader.result === 'string' ? reader.result.split(',')[1] : undefined;
      if (base64) resolve(base64);
      else reject(new Error('Unable to encode PDF'));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function ReportEmailForm({
  file,
  onClose,
  onSent,
}: {
  file: File;
  onClose: () => void;
  onSent: (recipient: string) => void;
}) {
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState(file.name.replace(/\.pdf$/, ''));
  const [message, setMessage] = useState('Καλησπέρα,\n\nΕπισυνάπτεται η αναφορά από το CRM.');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef<{ fields: string; id: string } | undefined>(undefined);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const recipient = to.trim();
    const fields = JSON.stringify([recipient, subject.trim(), message.trim()]);
    const id = attempt.current?.fields === fields ? attempt.current.id : crypto.randomUUID();
    attempt.current = { fields, id };
    setError('');
    setSending(true);
    try {
      const { data, error: sendError } = await supabase.functions.invoke<{ id: string }>('send-report', {
        timeout: 25_000,
        body: {
          to: recipient,
          subject: subject.trim(),
          message: message.trim(),
          filename: file.name,
          pdf: await encodePdf(file),
          requestId: id,
        },
      });
      if (sendError instanceof FunctionsHttpError) {
        const body = (await sendError.context.json().catch(() => null)) as { error?: string } | null;
        const status = sendError.context.status;
        setError(
          errors[body?.error ?? ''] ??
            (status === 404 ? errors.not_configured : status === 401 ? errors.not_authenticated : deliveryUnknown),
        );
      } else if (sendError || !data?.id) {
        setError(deliveryUnknown);
      } else {
        onSent(recipient);
      }
    } catch {
      setError(deliveryUnknown);
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      opened
      title="Αποστολή αναφοράς με email"
      centered
      withCloseButton={!sending}
      closeOnEscape={!sending}
      closeOnClickOutside={!sending}
      onClose={onClose}
      closeButtonProps={{ 'aria-label': 'Κλείσιμο αποστολής' }}
    >
      <form onSubmit={(event) => void send(event)}>
        <Stack>
          <Text size="sm">Συνημμένο PDF · {file.name}</Text>
          <Text size="sm" c="dimmed">
            Η αποστολή γίνεται μέσω της διεύθυνσης που έχει ρυθμιστεί για τον λογαριασμό σου. Οι απαντήσεις έρχονται στο
            εταιρικό email του λογαριασμού σου.
          </Text>
          <TextInput
            type="email"
            label="Παραλήπτης"
            autoComplete="email"
            required
            maxLength={254}
            disabled={sending}
            value={to}
            onChange={(event) => setTo(event.currentTarget.value)}
          />
          <TextInput
            label="Θέμα"
            required
            maxLength={180}
            disabled={sending}
            value={subject}
            onChange={(event) => setSubject(event.currentTarget.value)}
          />
          <Textarea
            label="Μήνυμα"
            required
            maxLength={4000}
            minRows={4}
            disabled={sending}
            value={message}
            onChange={(event) => setMessage(event.currentTarget.value)}
          />
          {error && (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          )}
          <Group justify="flex-end">
            <Button type="button" variant="default" disabled={sending} onClick={onClose}>
              Άκυρο
            </Button>
            <Button type="submit" loading={sending} disabled={!subject.trim() || !message.trim()}>
              Αποστολή
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

export function ReportEmail({ report, title }: { report: RefObject<HTMLElement | null>; title: string }) {
  const [file, setFile] = useState<File>();
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');

  async function prepare() {
    if (!report.current || preparing) return;
    setError('');
    setSentTo('');
    setPreparing(true);
    try {
      const pdf = await createReportPdf(report.current, title);
      if (pdf.size > maxPdfBytes) setError(errors.pdf_too_large);
      else setFile(pdf);
    } catch {
      setError('Το PDF δεν δημιουργήθηκε. Δοκίμασε ξανά.');
    } finally {
      setPreparing(false);
    }
  }

  return (
    <>
      <Button variant="default" loading={preparing} onClick={() => void prepare()}>
        Αποστολή αναφοράς με email
      </Button>
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
      {sentTo && (
        <Alert color="teal" role="status">
          Η υπηρεσία email παρέλαβε την αναφορά για αποστολή προς {sentTo}.
        </Alert>
      )}
      {file && (
        <ReportEmailForm
          file={file}
          onClose={() => setFile(undefined)}
          onSent={(recipient) => {
            setSentTo(recipient);
            setFile(undefined);
          }}
        />
      )}
    </>
  );
}
