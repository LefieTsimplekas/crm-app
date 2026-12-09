import { Anchor, Group, Stack, Table, Text, Title } from '@mantine/core';
import { Empty } from '../components/StateViews';
import { confirmedRevenue } from '../domain/stands';
import type { Lead } from '../domain/types';

const euros = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' });

export function HallRevenue({
  leads,
  year,
  onOpenCompany,
}: {
  leads: Lead[];
  year: number;
  onOpenCompany: (code: number, year: number) => void;
}) {
  const rows = confirmedRevenue(leads, year);
  const missing = rows.flatMap((row) => row.missing);
  return (
    <Stack gap="xs" miw={0}>
      <Title order={2} size="h4">
        Οικονομική εικόνα ανά περίπτερο
      </Title>
      <Text size="sm" c="dimmed">
        Συμφωνημένα ποσά επιβεβαιωμένων εκθετών, χωρίς ΦΠΑ.
      </Text>
      {rows.length ? (
        <Table.ScrollContainer minWidth={520}>
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                {['Περίπτερο', 'Εκθέτες', 'Συμφωνημένο ποσό', 'Χωρίς ποσό'].map((label) => (
                  <Table.Th key={label}>{label}</Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((row) => (
                <Table.Tr key={row.key}>
                  <Table.Td>{row.hall}</Table.Td>
                  <Table.Td>{row.count}</Table.Td>
                  <Table.Td>{euros.format(row.cents / 100)}</Table.Td>
                  <Table.Td>{row.missing.length}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
            <Table.Tfoot>
              <Table.Tr>
                <Table.Th>Σύνολο</Table.Th>
                <Table.Td>{rows.reduce((sum, row) => sum + row.count, 0)}</Table.Td>
                <Table.Td>{euros.format(rows.reduce((sum, row) => sum + row.cents, 0) / 100)}</Table.Td>
                <Table.Td>{missing.length}</Table.Td>
              </Table.Tr>
            </Table.Tfoot>
          </Table>
        </Table.ScrollContainer>
      ) : (
        <Empty title="Δεν υπάρχουν επιβεβαιωμένοι εκθέτες για αυτή τη χρονιά." />
      )}
      {missing.length > 0 && (
        <Stack gap={4}>
          <Title order={3} size="h5">
            Επιβεβαιωμένοι εκθέτες χωρίς ποσό
          </Title>
          {missing.map((lead) => (
            <Group gap="xs" key={lead.id}>
              <Anchor component="button" type="button" onClick={() => onOpenCompany(lead.code, year)}>
                {lead.companyName}
              </Anchor>
              <Text size="sm" c="dimmed">
                {lead.row.hall || 'Χωρίς περίπτερο'}
              </Text>
            </Group>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
