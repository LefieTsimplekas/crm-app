import { Alert, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { supabase } from '../data/supabase';
import type { StandBooking } from '../domain/stands';
import { dayFromISO, formatDay, todayDay } from '../domain/text';
import { CompanyFormDialog } from './CompanyFormDialog';

export function ExtendStandBookingDialog({
  booking,
  onClose,
  onSaved,
}: {
  booking: StandBooking;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState('');
  const currentDay = dayFromISO(booking.expires_on);

  return (
    <CompanyFormDialog
      title="Παράταση κράτησης"
      submitLabel="Αποθήκευση παράτασης"
      submitDisabled={stale}
      pending={pending}
      onClose={onClose}
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending || stale) return;
        const expiresOn = String(new FormData(event.currentTarget).get('expires_on') ?? '');
        const newDay = dayFromISO(expiresOn);
        if (newDay <= currentDay || newDay < todayDay()) {
          setError('Η νέα λήξη πρέπει να είναι μετά την τρέχουσα λήξη, από σήμερα και μετά.');
          return;
        }

        setPending(true);
        setError('');
        try {
          const { data, error: failure } = await supabase
            .from('stand_bookings')
            .update({ expires_on: expiresOn })
            .eq('id', booking.id)
            .eq('version', booking.version)
            .eq('status', 'held')
            .select('id')
            .maybeSingle();
          if (failure) throw failure;
          if (!data) {
            setStale(true);
            setError('Η κράτηση έχει αλλάξει. Κλείσε το παράθυρο και πάτησε «Ανανέωση λίστας».');
            return;
          }
          onSaved();
        } catch {
          setError('Η παράταση δεν αποθηκεύτηκε. Δοκίμασε ξανά.');
        } finally {
          setPending(false);
        }
      }}
    >
      <Text>
        {booking.year} · {booking.hall} · {booking.stand} · Λήξη {formatDay(currentDay)}
      </Text>
      <TextInput name="expires_on" type="date" label="Νέα λήξη κράτησης" required disabled={pending || stale} />
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
    </CompanyFormDialog>
  );
}
