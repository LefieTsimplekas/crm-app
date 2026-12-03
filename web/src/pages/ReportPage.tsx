import { Button, Group, NativeSelect, Paper, Progress, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { useRef, useState, type ReactNode } from 'react';
import { DataTable, type Column } from '../components/DataTable';
import { labelColumn, numberColumn } from '../components/metricColumns';
import { ErrorView, Loading } from '../components/StateViews';
import { usePref } from '../data/prefs';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { listValues } from '../domain/derive';
import { buildReport, reportPeriods, reportRange, type ReportPeriod } from '../domain/report';
import { defaultReportPreferences, measureReport, reportOrigins, reportTables } from '../domain/reportMetrics';
import { formatDay } from '../domain/text';
import type { Action, Lead } from '../domain/types';
import shared from './ListViews.module.css';
import classes from './ReportPage.module.css';
import { ReportCustomize } from './ReportCustomize';
import { ReportOriginCompanies } from './ReportOriginCompanies';
import { ReportOriginStage } from './ReportOriginStage';
import { ReportEmail } from './ReportEmail';
import { ReportShare } from './ReportShare';

const maxOverdue = 60;
const maxActions = 300;
const formatNumber = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 1 });
const conversion = (value: number | null) => (value === null ? '–' : `${value}%`);
const inputDay = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);

function textColumn<T>(label: string, value: (row: T) => string | null): Column<T> {
  return { key: label, label, render: (row) => value(row) ?? '', sortValue: value };
}

function ReportSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack component="section" gap="xs">
      <Title order={3} size="h4">
        {title}
      </Title>
      {children}
    </Stack>
  );
}

type ReportCard = { id: string; label: string; value: number | string; comparison?: string };

function ReportCards({ cards }: { cards: ReportCard[] }) {
  if (!cards.length) return null;
  return (
    <SimpleGrid cols={{ base: 2, sm: 3, lg: 5 }} spacing="sm" data-report-cards>
      {cards.map(({ id, label, value, comparison }) => (
        <Paper key={id} p="sm" withBorder className={classes.card}>
          <Text fw={700} fz="xl" ff="heading">
            {value}
          </Text>
          <Text size="xs" c="dimmed">
            {label}
          </Text>
          {comparison && (
            <Text size="xs" c="dimmed">
              {comparison}
            </Text>
          )}
        </Paper>
      ))}
    </SimpleGrid>
  );
}

function printReport(year: number, from: number, to: number) {
  const title = document.title;
  const restore = () => {
    document.title = title;
  };
  document.title = `Αναφορά leads ${year} ${inputDay(from)} έως ${inputDay(to)}`;
  window.addEventListener('afterprint', restore, { once: true });
  window.print();
}

export function ReportPage({ email, readOnly }: { email: string; readOnly: boolean }) {
  const { state, error, data, derived } = useData();
  const [preferredYear] = usePref('year', 0);
  const [threshold] = usePref('red', 21);
  const [preferences, setPreferences] = usePref('report', defaultReportPreferences);
  const [customizing, setCustomizing] = useState(false);
  const [selectedYear, setYear] = useState<number>();
  const [handler, setHandler] = useState('');
  const [period, setPeriod] = useState<ReportPeriod>('7');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const reportElement = useRef<HTMLDivElement>(null);

  if (state === 'idle' || state === 'loading') return <Loading />;
  if (state === 'error') return <ErrorView message={error} onRetry={() => void store.load()} />;

  const now = new Date();
  const years = new Set(listValues(data.lists, 'Χρονιά').map(Number).filter(Boolean));
  derived.leads.forEach((lead) => lead.year && years.add(lead.year));
  const latest = derived.leads.reduce((value, lead) => Math.max(value, lead.year), 0);
  const year = selectedYear ?? (preferredYear || latest || now.getFullYear());
  years.add(year);
  const defaultRange = reportRange('7', now);
  const range = reportRange(period, now, start, end);
  const report = buildReport(derived, data.lists, { year, handler, ...range, now, threshold });
  const { current, previous, stages, handlers, types, overdue, newLeads, actions } = report;
  const handlerOptions = [...new Set(listValues(data.lists, 'Χειριστής'))].filter((name) => !name.includes(','));
  const stageMax = Math.max(1, ...stages.map((stage) => stage.current));
  const comparison = (value: number | string) => `${year - 1}: ${value}`;

  const hidden = new Set(preferences.hidden);
  const show = (id: string) => !hidden.has(id);
  const yearCards = (
    [
      { id: 'leads', label: 'Leads', value: current.total, comparison: comparison(previous.total) },
      { id: 'open', label: 'Ανοιχτά', value: report.open },
      { id: 'exhibitors', label: 'Εκθέτες', value: current.exhibitors, comparison: comparison(previous.exhibitors) },
      { id: 'sponsors', label: 'Χορηγοί', value: current.sponsors, comparison: comparison(previous.sponsors) },
      {
        id: 'cancellations',
        label: 'Ακυρώσεις',
        value: current.cancellations,
        comparison: comparison(previous.cancellations),
      },
      {
        id: 'sqm',
        label: 'Τ.μ. εκθετών',
        value: formatNumber.format(current.sqm),
        comparison: comparison(formatNumber.format(previous.sqm)),
      },
      {
        id: 'conversion',
        label: 'Μετατροπή',
        value: conversion(current.conversion),
        comparison: comparison(conversion(previous.conversion)),
      },
    ] satisfies ReportCard[]
  ).filter(({ id }) => show(id));
  const activityCards = (
    [
      { id: 'actions', label: 'Ενέργειες', value: actions.length },
      { id: 'contacted', label: 'Εταιρείες με επαφή', value: report.contacted },
      { id: 'newLeads', label: 'Νέα leads', value: newLeads.length },
      { id: 'overdue', label: `Ανοιχτά ${threshold}+ ημ. χωρίς επαφή`, value: overdue.length },
      { id: 'noContact', label: 'Ανοιχτά χωρίς καμία επαφή', value: report.noContact },
    ] satisfies ReportCard[]
  ).filter(({ id }) => show(id));
  const custom = preferences.metrics
    .filter(({ id }) => show(id))
    .map((metric) => ({
      metric,
      ...measureReport(metric, report, handler),
    }));

  const demo = import.meta.env.MODE === 'demo';
  const reportTitle = `Αναφορά leads ${year} ${inputDay(range.from)} έως ${inputDay(range.to)}`;

  return (
    <Stack gap="md">
      <div className={`${classes.controls} ${shared.filters}`}>
        <NativeSelect
          label="Περίοδος ενεργειών"
          data={Object.entries(reportPeriods).map(([value, label]) => ({ value, label }))}
          value={period}
          onChange={(event) => setPeriod(event.currentTarget.value as ReportPeriod)}
        />
        {period === 'custom' && (
          <>
            <TextInput
              type="date"
              label="Από"
              value={start || inputDay(defaultRange.from)}
              onChange={(event) => setStart(event.currentTarget.value)}
            />
            <TextInput
              type="date"
              label="Έως"
              value={end || inputDay(defaultRange.to)}
              onChange={(event) => setEnd(event.currentTarget.value)}
            />
          </>
        )}
        <NativeSelect
          label="Χρονιά leads"
          data={[...years].sort((a, b) => a - b).map(String)}
          value={year}
          onChange={(event) => setYear(Number(event.currentTarget.value))}
        />
        <NativeSelect
          label="Χειριστής"
          data={[{ value: '', label: 'Όλοι' }, ...handlerOptions]}
          value={handler}
          onChange={(event) => setHandler(event.currentTarget.value)}
        />
        <Group align="flex-end">
          <Button variant="default" onClick={() => setCustomizing(true)}>
            Προσαρμογή αναφοράς
          </Button>
          <Button onClick={() => printReport(year, range.from, range.to)}>Αποθήκευση PDF / Εκτύπωση</Button>
          <ReportShare report={reportElement} title={reportTitle} />
          {!demo && !readOnly && <ReportEmail report={reportElement} title={reportTitle} />}
        </Group>
      </div>
      {customizing && (
        <ReportCustomize
          value={preferences}
          onClose={() => setCustomizing(false)}
          onSave={(next) => {
            setPreferences(next);
            setCustomizing(false);
          }}
          halls={[...listValues(data.lists, 'Hall'), ...report.yearLeads.map((lead) => lead.row.hall ?? '')]}
          stages={[...listValues(data.lists, 'Πορεία ενδιαφέροντος'), ...report.yearLeads.map((lead) => lead.stage)]}
          types={[...listValues(data.lists, 'Τύπος ενέργειας'), ...actions.map((action) => action.type)]}
        />
      )}
      <Stack component="article" gap="lg" className={classes.report} ref={reportElement}>
        <div>
          <Title order={2}>
            Αναφορά leads {year}
            {demo ? ' · DEMO' : ''}
            {handler && ` – ${handler}`}
          </Title>
          <Text c="dimmed" size="sm">
            {reportPeriods[period]} · {formatDay(range.from)} – {formatDay(range.to)} · Δημιουργήθηκε{' '}
            {now.toLocaleString('el-GR')}
            {email && ` από ${email}`}
          </Text>
        </div>
        {custom.length > 0 && (
          <ReportSection title="Δικές μου μετρήσεις">
            <ReportCards
              cards={custom.map(({ metric, total }) => ({
                id: metric.id,
                label: metric.label,
                value: metric.calculation === 'sqm' ? `${formatNumber.format(total)} τ.μ.` : formatNumber.format(total),
              }))}
            />
            {custom
              .filter(({ groups }) => groups.length > 0)
              .map(({ metric, groups }) => (
                <ReportSection key={metric.id} title={metric.label}>
                  <DataTable<(typeof groups)[number]>
                    id={`report-metric-${metric.id}`}
                    caption={metric.label}
                    rows={groups}
                    rowKey={(row) => row.label}
                    columns={[
                      labelColumn('Χειριστής'),
                      numberColumn(
                        'value',
                        metric.label,
                        (row) => row.value,
                        metric.calculation === 'sqm' ? ' τ.μ.' : '',
                      ),
                    ]}
                  />
                </ReportSection>
              ))}
          </ReportSection>
        )}
        {yearCards.length > 0 && (
          <ReportSection title={`Εικόνα χρονιάς ${year}`}>
            <ReportCards cards={yearCards} />
          </ReportSection>
        )}
        {(activityCards.length > 0 || (show('handlers') && handlers.length > 0)) && (
          <ReportSection title="Δραστηριότητα περιόδου">
            <ReportCards cards={activityCards} />
            {show('handlers') && handlers.length > 0 && (
              <DataTable<(typeof handlers)[number]>
                id="rh"
                caption="Δραστηριότητα ανά χειριστή"
                rows={handlers}
                rowKey={(row) => row.label}
                columns={[
                  labelColumn('Χειριστής'),
                  numberColumn('actions', 'Ενέργειες', (row) => row.actions),
                  numberColumn('companies', 'Εταιρείες', (row) => row.companies),
                  ...types.map((type) =>
                    numberColumn<(typeof handlers)[number]>(`type:${type}`, type, (row) => row.byType.get(type) ?? 0),
                  ),
                  numberColumn('open', 'Ανοιχτά leads', (row) => row.open),
                  numberColumn('overdue', 'Καθυστερημένα', (row) => row.overdue),
                ]}
              />
            )}
          </ReportSection>
        )}
        {show('pipeline') && (
          <ReportSection title={`Pipeline ${year}`}>
            {stages.length ? (
              <DataTable<(typeof stages)[number]>
                id="report-pipeline"
                caption="Pipeline ανά στάδιο"
                rows={stages}
                rowKey={(row) => row.label}
                columns={[
                  {
                    ...labelColumn<(typeof stages)[number]>('Πορεία'),
                    render: (row) => (
                      <Stack gap={4}>
                        <Text size="sm">{row.label}</Text>
                        <Progress value={(100 * row.current) / stageMax} size="xs" aria-label={row.label} />
                      </Stack>
                    ),
                  },
                  numberColumn('current', String(year), (row) => row.current),
                  numberColumn('previous', String(year - 1), (row) => row.previous),
                  numberColumn('sqm', 'Τ.μ.', (row) => row.sqm),
                ]}
              />
            ) : (
              <Text size="sm" c="dimmed">
                Δεν έχουν οριστεί στάδια ενδιαφέροντος.
              </Text>
            )}
          </ReportSection>
        )}
        {show('originStage') && (
          <ReportSection title={reportTables.originStage}>
            <ReportOriginStage leads={report.yearLeads} lists={data.lists} title={reportTables.originStage} />
          </ReportSection>
        )}
        {show('originCompanies') && (
          <ReportOriginCompanies leads={report.yearLeads} origins={reportOrigins(derived.leads, data.lists)} />
        )}
        {show('followUp') && (
          <ReportSection title={`Θέλουν επαφή (${overdue.length})`}>
            {overdue.length ? (
              <DataTable<(typeof overdue)[number]>
                id="rl"
                caption="Leads που θέλουν επικοινωνία"
                rows={overdue.slice(0, maxOverdue)}
                rowKey={(row) => row.lead.id}
                columns={[
                  textColumn('Εταιρεία', (row) => row.lead.companyName),
                  textColumn('Χειριστής', (row) => row.lead.handler),
                  textColumn('Πορεία', (row) => row.lead.stage),
                  {
                    ...textColumn<(typeof overdue)[number]>(
                      'Τελευταία επαφή',
                      (row) => formatDay(row.lead.lastDay) || 'καμία',
                    ),
                    filterValue: (row) => formatDay(row.lead.lastDay) || 'καμία',
                    sortValue: (row) => row.lead.lastDay || null,
                  },
                  numberColumn('days', 'Ημέρες', (row) => row.days),
                  textColumn('Τι έγινε τελευταία', (row) => row.lead.lastDescription),
                ]}
              />
            ) : (
              <Text size="sm" c="dimmed">
                Κανένα ανοιχτό lead δεν έχει μείνει {threshold}+ ημέρες χωρίς επαφή.
              </Text>
            )}
            {overdue.length > maxOverdue && (
              <Text size="xs" c="dimmed">
                …και {overdue.length - maxOverdue} ακόμα στην Παρακολούθηση.
              </Text>
            )}
          </ReportSection>
        )}
        {show('newLeadTable') && newLeads.length > 0 && (
          <ReportSection title={`Νέα leads περιόδου (${newLeads.length})`}>
            <DataTable<Lead>
              id="rn"
              caption="Νέα leads περιόδου"
              rows={newLeads}
              rowKey={(row) => row.id}
              columns={[
                textColumn('Εταιρεία', (row) => row.companyName),
                numberColumn('year', 'Χρονιά', (row) => row.year),
                textColumn('Προέλευση', (row) => row.row.source),
                textColumn('Χειριστής', (row) => row.handler),
                textColumn('Πορεία', (row) => row.stage),
              ]}
            />
          </ReportSection>
        )}
        {show('actionTable') && (
          <ReportSection title={`Ενέργειες περιόδου (${actions.length})`}>
            {actions.length ? (
              <DataTable<Action>
                id="ra"
                caption="Ενέργειες περιόδου"
                rows={actions.slice(0, maxActions)}
                rowKey={(row) => row.id}
                columns={[
                  {
                    ...textColumn<Action>('Ημερομηνία', (row) => formatDay(row.day)),
                    filterValue: (row) => formatDay(row.day),
                    sortValue: (row) => row.day || null,
                  },
                  textColumn('Εταιρεία', (row) => row.companyName),
                  textColumn('Τύπος', (row) => row.type),
                  textColumn('Περιγραφή', (row) => row.description),
                  textColumn('Χειριστής', (row) => row.handler),
                ]}
              />
            ) : (
              <Text size="sm" c="dimmed">
                Καμία ενέργεια στην περίοδο.
              </Text>
            )}
            {actions.length > maxActions && (
              <Text size="xs" c="dimmed">
                Εμφανίζονται οι {maxActions} πιο πρόσφατες ενέργειες.
              </Text>
            )}
          </ReportSection>
        )}
      </Stack>
    </Stack>
  );
}
