import { Alert, NativeSelect, Textarea, TextInput } from '@mantine/core';
import { useRef, useState, type SubmitEvent } from 'react';
import { refreshFollowUps } from '../data/followUps';
import { supabase } from '../data/supabase';
import { followUpToday } from '../domain/followUps';
import type { Company, Lead } from '../domain/types';
import { CompanyFormDialog } from './CompanyFormDialog';

export function FollowUpForm({
  company,
  initialLead,
  onClose,
  onSaved,
}: {
  company: Company;
  initialLead?: Lead;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [leadId, setLeadId] = useState(initialLead ? String(initialLead.id) : '');
  const [dueOn, setDueOn] = useState('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef<{ id: string; content: string } | null>(null);
  const leads = [...company.leads].sort((a, b) => b.year - a.year);
  const lead = leads.find((item) => String(item.id) === leadId);

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!lead || !dueOn || dueOn < followUpToday() || !note.trim()) {
      setError('Επίλεξε lead, βάλε ημερομηνία από σήμερα και μετά και γράψε μια σημείωση.');
      return;
    }

    const fields = { lead_id: lead.id, due_on: dueOn, note: note.trim() };
    const content = JSON.stringify(fields);
    const id = attempt.current?.content === content ? attempt.current.id : crypto.randomUUID();
    attempt.current = { id, content };
    setPending(true);
    setError('');
    try {
      const { error } = await supabase
        .from('follow_up_reminders')
        .upsert({ id, ...fields }, { onConflict: 'id', ignoreDuplicates: true });
      if (error) {
        setError(
          error.code === 'PGRST205'
            ? 'Οι υπενθυμίσεις χρειάζονται ενεργοποίηση στη βάση.'
            : 'Η υπενθύμιση δεν αποθηκεύτηκε. Δοκίμασε ξανά.',
        );
        return;
      }
      refreshFollowUps();
      onSaved('Η υπενθύμιση αποθηκεύτηκε.');
    } catch {
      setError('Η υπενθύμιση δεν αποθηκεύτηκε. Δοκίμασε ξανά.');
    } finally {
      setPending(false);
    }
  }

  return (
    <CompanyFormDialog
      title="Νέα υπενθύμιση επανεπικοινωνίας"
      submitLabel="Αποθήκευση"
      submitDisabled={!leads.length}
      pending={pending}
      onClose={onClose}
      onSubmit={(event) => void save(event)}
    >
      <TextInput label="Εταιρεία" value={company.name} readOnly />
      <NativeSelect
        label="Χρονιά lead"
        data={[
          { value: '', label: 'Επίλεξε χρονιά' },
          ...leads.map(({ id, year }) => ({ value: String(id), label: String(year) })),
        ]}
        value={lead ? leadId : ''}
        onChange={(event) => setLeadId(event.currentTarget.value)}
        required
        disabled={pending || !leads.length}
      />
      <TextInput
        label="Ημερομηνία υπενθύμισης"
        type="date"
        min={followUpToday()}
        value={dueOn}
        onChange={(event) => setDueOn(event.currentTarget.value)}
        data-autofocus
        required
        disabled={pending}
      />
      <Textarea
        label="Σημείωση υπενθύμισης"
        description="Θα είναι ορατή στην ομάδα."
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
        required
        disabled={pending}
      />
      {!leads.length && <Alert color="yellow">Η εταιρεία χρειάζεται lead για να ορίσεις υπενθύμιση.</Alert>}
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
    </CompanyFormDialog>
  );
}
