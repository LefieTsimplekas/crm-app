import { Table, Text } from '@mantine/core';
import type { buildReport } from '../domain/report';
import { buildOriginStageMatrix } from '../domain/reportMetrics';
import type { Dataset } from '../domain/types';
import classes from './ReportPage.module.css';

export function ReportOriginStage({
  leads,
  lists,
  title,
}: {
  leads: ReturnType<typeof buildReport>['yearLeads'];
  lists: Dataset['lists'];
  title: string;
}) {
  const { columns, rows, total } = buildOriginStageMatrix(leads, lists);

  if (!rows.length) {
    return (
      <Text size="sm" c="dimmed">
        Δεν υπάρχουν leads για την επιλεγμένη χρονιά και τον χειριστή.
      </Text>
    );
  }

  return (
    <>
      <Text size="sm" c="dimmed">
        Πλήθος leads της επιλεγμένης χρονιάς και του χειριστή, ανά προέλευση και τρέχον στάδιο.
      </Text>
      {/* Ο πίνακας έχει οριζόντια κύλιση και πρέπει να δέχεται εστίαση από το πληκτρολόγιο. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className={classes.matrixScroll} tabIndex={0} role="region" aria-label={title}>
        <Table
          striped
          withTableBorder
          withColumnBorders
          data-report-matrix
          className={classes.matrix}
          aria-label={title}
        >
          <Table.Thead>
            <Table.Tr>
              <Table.Th scope="col">Προέλευση</Table.Th>
              {columns.map(({ key, label }) => (
                <Table.Th key={key} scope="col">
                  {label}
                </Table.Th>
              ))}
              <Table.Th scope="col">Σύνολο</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map(({ key, label, counts, total }) => (
              <Table.Tr key={key}>
                <Table.Th scope="row">{label}</Table.Th>
                {columns.map((column, index) => (
                  <Table.Td key={column.key}>{counts[index]}</Table.Td>
                ))}
                <Table.Td fw={700}>{total}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
          <Table.Tfoot>
            <Table.Tr>
              <Table.Th scope="row">Σύνολο</Table.Th>
              {columns.map(({ key, total }) => (
                <Table.Td key={key}>{total}</Table.Td>
              ))}
              <Table.Td>{total}</Table.Td>
            </Table.Tr>
          </Table.Tfoot>
        </Table>
      </div>
    </>
  );
}
