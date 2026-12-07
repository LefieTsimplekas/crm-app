import { Anchor, Button, Group, NativeSelect, Stack, Table, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { usePref } from '../data/prefs';
import { useStandBookings } from '../data/standBookings';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { bookingLabel, hallKey, standKey, standNames } from '../domain/stands';
import { dayFromISO, formatDay } from '../domain/text';

export function StandBookingsPage({
  onOpenCompany,
  revision,
}: {
  onOpenCompany: (code: number) => void;
  revision: number;
}) {
  const { derived, state: leadsState } = useData();
  const [trackingYear] = usePref('year', 0);
  const [selectedYear, setYear] = useState<number>();
  const [hall, setHall] = useState('');
  const years = [...new Set(derived.leads.map((lead) => lead.year))].sort((a, b) => b - a);
  const year = selectedYear ?? (trackingYear || years[0] || new Date().getFullYear());
  const { state, refresh } = useStandBookings({ year, revision });
  const bookings = state.status === 'ready' ? state.rows : [];
  const leads = new Map(derived.leads.map((lead) => [lead.id, lead]));
  const rows = bookings.map((booking) => ({
    key: `booking-${booking.id}`,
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
  const visible = rows.filter((row) => !hall || hallKey(row.hall) === hall);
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
          }}
        />
        <NativeSelect
          label="Περίπτερο"
          value={halls.has(hall) ? hall : ''}
          data={[{ value: '', label: 'Όλα' }, ...Array.from(halls, ([value, label]) => ({ value, label }))]}
          onChange={(event) => setHall(event.currentTarget.value)}
        />
        <Button variant="default" onClick={refresh}>
          Ανανέωση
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
        <Empty title="Δεν υπάρχουν καταχωρισμένες κρατήσεις ή επιβεβαιώσεις." />
      ) : (
        <Table.ScrollContainer minWidth={620}>
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                {['Περίπτερο', 'Stand', 'Εταιρεία', 'Κατάσταση', 'Λήξη'].map((label) => (
                  <Table.Th key={label}>{label}</Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {visible.map((row) => {
                const code = row.code;
                return (
                  <Table.Tr key={row.key}>
                    <Table.Td>{row.hall}</Table.Td>
                    <Table.Td>{row.stand}</Table.Td>
                    <Table.Td>
                      {code !== undefined ? (
                        <Anchor component="button" type="button" onClick={() => onOpenCompany(code)}>
                          {row.company}
                        </Anchor>
                      ) : (
                        '—'
                      )}
                    </Table.Td>
                    <Table.Td>{row.status}</Table.Td>
                    <Table.Td>{row.expires || '—'}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      <Text size="sm" c="dimmed">
        Οι ληγμένες κρατήσεις παραμένουν δεσμευμένες μέχρι να παραταθούν ή να αποδεσμευτούν.
      </Text>
    </Stack>
  );
}
