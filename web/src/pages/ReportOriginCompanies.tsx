import { MultiSelect, Stack, Table, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { Emails } from '../components/Emails';
import { companiesByReportOrigin, reportTables } from '../domain/reportMetrics';
import type { Lead } from '../domain/types';
import classes from './ReportPage.module.css';

const optionValue = (key: string) => `origin:${key}`;

export function ReportOriginCompanies({ leads, origins }: { leads: Lead[]; origins: ReadonlyMap<string, string> }) {
  const [selected, setSelected] = useState<string[]>([]);
  const options = Array.from(origins, ([key, label]) => ({ value: optionValue(key), label, key }));
  const active = new Set(selected);
  const chosen = options.filter(({ value }) => active.has(value));
  const rows = companiesByReportOrigin(
    leads,
    origins,
    chosen.map(({ key }) => key),
  );
  const title = reportTables.originCompanies;

  return (
    <Stack component="section" gap="xs">
      <Title order={3} size="h4" data-report-controls={chosen.length ? undefined : ''}>
        {title}
      </Title>
      <div data-report-controls>
        <MultiSelect
          label="Προέλευση εταιρειών"
          placeholder="Επίλεξε μία ή περισσότερες προελεύσεις"
          searchable
          clearable
          clearButtonProps={{ 'aria-label': 'Καθαρισμός επιλογής προέλευσης' }}
          nothingFoundMessage="Δεν βρέθηκαν προελεύσεις."
          data={options}
          value={selected}
          onChange={setSelected}
        />
      </div>
      {chosen.length > 0 && (
        <>
          <Text size="sm" c="dimmed">
            {chosen.map(({ label }) => label).join(' · ')} — {rows.length} εταιρείες στη χρονιά και στον χειριστή της
            αναφοράς
          </Text>
          {rows.length ? (
            <Table striped withTableBorder aria-label={title} className={classes.originCompanies} data-report-contacts>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th scope="col">Εταιρεία</Table.Th>
                  <Table.Th scope="col">Προέλευση</Table.Th>
                  <Table.Th scope="col">Email</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map(({ code, name, origins: companyOrigins, emails }) => (
                  <Table.Tr key={code}>
                    <Table.Th scope="row">{name}</Table.Th>
                    <Table.Td>{companyOrigins.join(' · ')}</Table.Td>
                    <Table.Td>{emails.length ? <Emails value={emails.join(' · ')} /> : '—'}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          ) : (
            <Text size="sm" c="dimmed">
              Δεν υπάρχουν εταιρείες για τις επιλεγμένες προελεύσεις.
            </Text>
          )}
        </>
      )}
    </Stack>
  );
}
