import { ActionIcon, Button, Checkbox, Collapse, Group, Paper, Stack, Table, Text } from '@mantine/core';
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react';
import { useState } from 'react';
import { usePref } from '../data/prefs';
import type { buildReport } from '../domain/report';
import { buildOriginStageMatrix, defaultMatrixColumns } from '../domain/reportMetrics';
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
  const [customizing, setCustomizing] = useState(false);
  const [preferences, setPreferences] = usePref('matrixColumns', defaultMatrixColumns);
  const { allColumns, columns, rows, total } = buildOriginStageMatrix(leads, lists, preferences);

  function move(index: number, offset: number) {
    const order = [...new Set([...preferences.order, ...allColumns.map(({ key }) => key)])];
    const from = order.indexOf(allColumns[index].key);
    const to = order.indexOf(allColumns[index + offset].key);
    [order[from], order[to]] = [order[to], order[from]];
    setPreferences({ ...preferences, order });
  }

  if (!rows.length) {
    return (
      <Text size="sm" c="dimmed">
        Δεν υπάρχουν leads για την επιλεγμένη χρονιά και τον χειριστή.
      </Text>
    );
  }

  return (
    <>
      <Stack gap="xs" data-report-controls>
        <Group>
          <Button
            variant="default"
            size="compact-sm"
            aria-expanded={customizing}
            onClick={() => setCustomizing(!customizing)}
          >
            Στήλες πίνακα
          </Button>
        </Group>
        <Collapse expanded={customizing}>
          <Paper withBorder p="sm">
            <Stack gap="xs">
              {allColumns.map(({ key, label }, index) => (
                <Group key={key} justify="space-between" gap="xs">
                  <Checkbox
                    label={label}
                    checked={!preferences.hidden.includes(key)}
                    onChange={(event) =>
                      setPreferences({
                        ...preferences,
                        hidden: event.currentTarget.checked
                          ? preferences.hidden.filter((item) => item !== key)
                          : [...preferences.hidden, key],
                      })
                    }
                  />
                  <Group gap={4} wrap="nowrap">
                    <ActionIcon
                      variant="default"
                      aria-label={`Μετακίνηση «${label}» αριστερά`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <IconArrowUp size={16} />
                    </ActionIcon>
                    <ActionIcon
                      variant="default"
                      aria-label={`Μετακίνηση «${label}» δεξιά`}
                      disabled={index === allColumns.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <IconArrowDown size={16} />
                    </ActionIcon>
                  </Group>
                </Group>
              ))}
              <Group>
                <Button variant="subtle" size="compact-sm" onClick={() => setPreferences(defaultMatrixColumns)}>
                  Επαναφορά στηλών
                </Button>
              </Group>
            </Stack>
          </Paper>
        </Collapse>
      </Stack>
      <Text size="sm" c="dimmed">
        Πλήθος leads της επιλεγμένης χρονιάς και του χειριστή, ανά προέλευση και τρέχον στάδιο.
        {columns.length < allColumns.length && ' Τα σύνολα αφορούν τις ορατές στήλες.'}
      </Text>
      {!columns.length ? (
        <Text size="sm" c="dimmed">
          Επίλεξε τουλάχιστον μία στήλη για να εμφανιστεί ο πίνακας.
        </Text>
      ) : (
        <>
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
      )}
    </>
  );
}
