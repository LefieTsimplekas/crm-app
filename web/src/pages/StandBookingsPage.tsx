import { Anchor, Button, Group, NativeSelect, Stack, Table, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { ExtendStandBookingDialog } from '../components/ExtendStandBookingDialog';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { usePref } from '../data/prefs';
import { useStandBookings } from '../data/standBookings';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { bookingLabel, hallKey, standKey, standNames, type StandBooking } from '../domain/stands';
import { dayFromISO, formatDay } from '../domain/text';

export function StandBookingsPage({
  onOpenCompany,
  revision,
  readOnly,
}: {
  onOpenCompany: (code: number, year: number) => void;
  revision: number;
  readOnly: boolean;
}) {
  const { derived, state: leadsState } = useData();
  const [trackingYear] = usePref('year', 0);
  const [selectedYear, setYear] = useState<number>();
  const [hall, setHall] = useState('');
  const [company, setCompany] = useState('');
  const [stand, setStand] = useState('');
  const [status, setStatus] = useState('');
  const [extending, setExtending] = useState<StandBooking>();
  const years = [...new Set(derived.leads.map((lead) => lead.year))].sort((a, b) => b - a);
  const year = selectedYear ?? (trackingYear || years[0] || new Date().getFullYear());
  const { state, refresh } = useStandBookings({ year, revision });
  const bookings = state.status === 'ready' ? state.rows : [];
  const leads = new Map(derived.leads.map((lead) => [lead.id, lead]));
  const rows = bookings.map((booking) => ({
    key: `booking-${booking.id}`,
    heldBooking: booking.status === 'held' ? booking : undefined,
    hall: booking.hall,
    stand: booking.stand,
    company: leads.get(booking.lead_id)?.companyName,
    code: leads.get(booking.lead_id)?.code,
    status: bookingLabel(booking),
    expires: formatDay(dayFromISO(booking.expires_on)),
  }));
  const registered = new Set(bookings.map((row) => `${row.lead_id}/${row.hall_key}/${row.stand_key}`));
  for (const lead of derived.leads) {
    const leadHall = lead.row.hall?.trim();
    if (lead.year !== year || !lead.won || !leadHall) continue;
    for (const stand of new Map(standNames(lead.row.stand).map((value) => [standKey(value), value])).values()) {
      if (registered.has(`${lead.id}/${hallKey(leadHall)}/${standKey(stand)}`)) continue;
      rows.push({
        key: `lead-${lead.id}-${standKey(stand)}`,
        heldBooking: undefined,
        hall: leadHall,
        stand,
        company: lead.companyName,
        code: lead.code,
        status: 'Επιβεβαιωμένο από lead',
        expires: '',
      });
    }
  }
  const halls = new Map(rows.map((row) => [hallKey(row.hall), row.hall]));
  const companyOptions = rows.flatMap((row) =>
    row.code === undefined || !row.company ? [] : [{ value: String(row.code), label: row.company }],
  );
  const standOptions = rows.map((row) => ({ value: standKey(row.stand), label: row.stand }));
  const statusOptions = rows.map((row) => ({ value: row.status, label: row.status }));
  const visible = rows.filter(
    (row) =>
      (!hall || hallKey(row.hall) === hall) &&
      (!company || String(row.code) === company) &&
      (!stand || standKey(row.stand) === stand) &&
      (!status || row.status === status),
  );
  visible.sort(
    (a, b) =>
      a.hall.localeCompare(b.hall, 'el', { numeric: true }) || a.stand.localeCompare(b.stand, 'el', { numeric: true }),
  );

  return (
    <Stack gap="sm">
      <Title order={2}>Κρατήσεις stand</Title>
      <Group align="end">
        <NativeSelect
          label="Χρονιά"
          value={String(year)}
          data={[...new Set([year, ...years])].map(String)}
          onChange={(event) => {
            setYear(Number(event.currentTarget.value));
            setHall('');
            setCompany('');
            setStand('');
            setStatus('');
          }}
        />
        <NativeSelect
          label="Περίπτερο"
          value={hall}
          data={filterOptions(
            Array.from(halls, ([value, label]) => ({ value, label })),
            hall,
          )}
          onChange={(event) => setHall(event.currentTarget.value)}
        />
        <NativeSelect
          label="Εταιρεία"
          value={company}
          data={filterOptions(companyOptions, company)}
          onChange={(event) => setCompany(event.currentTarget.value)}
        />
        <NativeSelect
          label="Stand"
          value={stand}
          data={filterOptions(standOptions, stand)}
          onChange={(event) => setStand(event.currentTarget.value)}
        />
        <NativeSelect
          label="Κατάσταση"
          value={status}
          data={filterOptions(statusOptions, status)}
          onChange={(event) => setStatus(event.currentTarget.value)}
        />
        <Button variant="default" onClick={refresh}>
          Ανανέωση λίστας
        </Button>
      </Group>
      {state.status === 'loading' || leadsState === 'loading' || leadsState === 'idle' ? (
        <Loading />
      ) : state.status === 'error' || leadsState === 'error' ? (
        <ErrorView
          message="Δεν φορτώθηκαν οι κρατήσεις ή τα leads."
          onRetry={() => {
            refresh();
            void store.load();
          }}
        />
      ) : visible.length === 0 ? (
        <Empty
          title={
            rows.length
              ? 'Δεν υπάρχουν κρατήσεις με αυτά τα φίλτρα.'
              : 'Δεν υπάρχουν καταχωρισμένες κρατήσεις ή επιβεβαιώσεις.'
          }
        />
      ) : (
        <Table.ScrollContainer minWidth={620}>
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                {['Περίπτερο', 'Stand', 'Εταιρεία', 'Κατάσταση', 'Λήξη', ...(readOnly ? [] : ['Ενέργειες'])].map(
                  (label) => (
                    <Table.Th key={label}>{label}</Table.Th>
                  ),
                )}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {visible.map((row) => {
                const { code, heldBooking } = row;
                return (
                  <Table.Tr key={row.key}>
                    <Table.Td>{row.hall}</Table.Td>
                    <Table.Td>{row.stand}</Table.Td>
                    <Table.Td>
                      {code !== undefined ? (
                        <Anchor component="button" type="button" onClick={() => onOpenCompany(code, year)}>
                          {row.company}
                        </Anchor>
                      ) : (
                        '—'
                      )}
                    </Table.Td>
                    <Table.Td>{row.status}</Table.Td>
                    <Table.Td>{row.expires || '—'}</Table.Td>
                    {!readOnly && (
                      <Table.Td>
                        {heldBooking && (
                          <Button
                            size="compact-xs"
                            variant="default"
                            aria-label={`Παράταση κράτησης ${row.stand}, ${row.hall}`}
                            onClick={() => setExtending(heldBooking)}
                          >
                            Παράταση κράτησης
                          </Button>
                        )}
                      </Table.Td>
                    )}
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {!readOnly && extending && (
        <ExtendStandBookingDialog
          booking={extending}
          onClose={() => setExtending(undefined)}
          onSaved={() => {
            setExtending(undefined);
            refresh();
            notifications.show({ message: 'Η κράτηση παρατάθηκε.', color: 'green' });
          }}
        />
      )}
      <Text size="sm" c="dimmed">
        Οι ληγμένες κρατήσεις παραμένουν δεσμευμένες μέχρι να παραταθούν ή να αποδεσμευτούν.
      </Text>
    </Stack>
  );
}

function filterOptions(options: { value: string; label: string }[], selected: string) {
  const values = new Map(options.map(({ value, label }) => [value, label]));
  if (selected && !values.has(selected)) values.set(selected, selected);
  const sorted = [...values].sort((a, b) => a[1].localeCompare(b[1], 'el', { numeric: true }));
  return [{ value: '', label: 'Όλα' }, ...sorted.map(([value, label]) => ({ value, label }))];
}
