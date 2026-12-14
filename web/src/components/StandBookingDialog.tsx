import { Alert, Autocomplete, NativeSelect, SimpleGrid, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useStandBookings } from '../data/standBookings';
import { supabase } from '../data/supabase';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { listValues } from '../domain/derive';
import { bookingLabel, hallKey, standKey, standNames, type StandBooking } from '../domain/stands';
import { dayFromISO, formatDay } from '../domain/text';
import type { LeadRow } from '../domain/types';
import { CompanyFormDialog } from './CompanyFormDialog';
import { ErrorView, Loading } from './StateViews';

type Props = { lead: LeadRow; onClose: () => void; onSaved: () => void };

async function bookingConflict(lead: LeadRow, hall: string, stand: string) {
  const fallback = 'Το stand είναι ήδη δεσμευμένο για αυτή τη χρονιά. Δες την καρτέλα «Κρατήσεις stand».';
  const hallId = hallKey(hall);
  const standId = standKey(stand);
  const leads = store.getSnapshot().derived.leads;
  try {
    const { data } = await supabase
      .from('stand_bookings')
      .select('lead_id, expires_on, status')
      .eq('year', lead.year)
      .eq('hall_key', hallId)
      .eq('stand_key', standId)
      .neq('status', 'released')
      .maybeSingle<Pick<StandBooking, 'lead_id' | 'expires_on' | 'status'>>();
    if (data) {
      const company = leads.find((item) => item.id === data.lead_id)?.companyName;
      if (!company) return fallback;
      return data.status === 'held'
        ? `Το stand είναι σε κράτηση για «${company}» έως ${formatDay(dayFromISO(data.expires_on))}.`
        : `Το stand έχει επιβεβαιωθεί για «${company}».`;
    }
    const confirmed = leads.find(
      (item) =>
        item.id !== lead.id &&
        item.year === lead.year &&
        item.won &&
        hallKey(item.row.hall ?? '') === hallId &&
        standNames(item.row.stand).some((name) => standKey(name) === standId),
    );
    return confirmed ? `Το stand έχει επιβεβαιωθεί για «${confirmed.companyName}».` : fallback;
  } catch {
    return fallback;
  }
}

export function StandBookingDialog({
  lead,
  initialSelection,
  onClose,
  onSaved,
}: Props & { initialSelection?: string }) {
  const { state, refresh } = useStandBookings({ year: lead.year, leadId: lead.id });
  const [selected, setSelected] = useState(initialSelection ?? '');
  const booking = state.status === 'ready' ? state.rows.find((row) => String(row.id) === selected) : undefined;
  const missing = state.status === 'ready' && !!selected && !booking;
  if (state.status !== 'ready' || missing) {
    return (
      <CompanyFormDialog
        title="Κράτηση stand"
        pending={false}
        submitDisabled
        submitLabel="Αποθήκευση"
        onClose={onClose}
        onSubmit={(event) => event.preventDefault()}
      >
        {state.status === 'loading' ? (
          <Loading />
        ) : missing ? (
          <Alert>Ο χώρος αποδεσμεύτηκε. Κλείσε το παράθυρο για να δεις τους ενεργούς χώρους.</Alert>
        ) : (
          <ErrorView message="Δεν φορτώθηκαν οι κρατήσεις." onRetry={refresh} />
        )}
      </CompanyFormDialog>
    );
  }
  return (
    <BookingEditor
      key={booking?.id ?? 'new'}
      lead={lead}
      booking={booking}
      bookings={state.rows}
      prefillStand={initialSelection === undefined}
      selected={selected}
      onSelect={setSelected}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function BookingEditor({
  lead,
  booking,
  bookings,
  prefillStand,
  selected,
  onSelect,
  onClose,
  onSaved,
}: Props & {
  booking?: StandBooking;
  bookings: StandBooking[];
  prefillStand: boolean;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const { data } = useData();
  const halls = [...new Set(listValues(data.lists, 'Hall'))].filter(Boolean);
  const existingStands = standNames(lead.stand);
  const [status, setStatus] = useState<StandBooking['status']>(booking?.status ?? 'held');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  return (
    <CompanyFormDialog
      title={`Κράτηση stand · ${lead.year}`}
      submitLabel="Αποθήκευση"
      pending={pending}
      onClose={onClose}
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        const form = new FormData(event.currentTarget);
        const hall = String(form.get('hall') ?? '').trim();
        const stand = String(form.get('stand') ?? '').trim();
        const expires_on = status === 'held' ? String(form.get('expires_on') ?? '') : null;
        if (
          status !== 'released' &&
          (!hallKey(hall) || !stand || /[/,;+]/.test(stand) || (status === 'held' && !expires_on))
        ) {
          setError('Συμπλήρωσε περίπτερο, έναν κωδικό stand και ημερομηνία λήξης για προσωρινή κράτηση.');
          return;
        }
        setPending(true);
        setError('');
        try {
          const fields = status === 'released' ? { status } : { hall, stand, status, expires_on };
          const query = supabase.from('stand_bookings');
          const write = booking
            ? query.update(fields).eq('id', booking.id).eq('version', booking.version)
            : query.insert({ ...fields, lead_id: lead.id, year: lead.year });
          const { data, error: failure } = await write.select('id').maybeSingle();
          if (failure?.code === '23505') {
            setError(await bookingConflict(lead, hall, stand));
            return;
          }
          if (failure) throw failure;
          if (!data) {
            setError('Η κράτηση έχει ενημερωθεί. Άνοιξε ξανά το παράθυρο για να δεις την τρέχουσα κατάσταση.');
            return;
          }
          onSaved();
        } catch {
          setError('Η κράτηση δεν αποθηκεύτηκε. Δοκίμασε ξανά.');
        } finally {
          setPending(false);
        }
      }}
    >
      <NativeSelect
        label="Κράτηση"
        value={selected}
        disabled={pending}
        onChange={(event) => onSelect(event.currentTarget.value)}
        data={[
          { value: '', label: 'Νέα κράτηση' },
          ...bookings.map((row) => ({
            value: String(row.id),
            label: `${row.hall} · ${row.stand} · ${bookingLabel(row)}`,
          })),
        ]}
      />
      <NativeSelect
        label="Κατάσταση"
        value={status}
        disabled={pending}
        onChange={(event) => setStatus(event.currentTarget.value as StandBooking['status'])}
        data={[
          { value: 'held', label: 'Σε κράτηση' },
          { value: 'confirmed', label: 'Επιβεβαιωμένο' },
          ...(booking ? [{ value: 'released', label: 'Αποδέσμευση' }] : []),
        ]}
      />
      {status === 'released' ? (
        <Text>
          Το {booking?.hall} · {booking?.stand} θα αποδεσμευτεί με την αποθήκευση.
        </Text>
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <Autocomplete
              name="hall"
              label="Περίπτερο"
              data={halls}
              comboboxProps={{ withinPortal: false }}
              required
              maxLength={100}
              defaultValue={booking?.hall ?? lead.hall ?? ''}
              disabled={pending}
            />
            <TextInput
              name="stand"
              label="Stand"
              required
              maxLength={50}
              description="Ένα stand ανά καταχώριση."
              defaultValue={booking?.stand ?? (prefillStand && existingStands.length === 1 ? existingStands[0] : '')}
              disabled={pending}
            />
          </SimpleGrid>
          {status === 'held' && (
            <TextInput
              name="expires_on"
              type="date"
              label="Λήξη κράτησης"
              required
              defaultValue={booking?.expires_on ?? ''}
              disabled={pending}
            />
          )}
        </>
      )}
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
    </CompanyFormDialog>
  );
}
