import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Collapse,
  Group,
  NativeSelect,
  Paper,
  Text,
  TextInput,
  UnstyledButton,
  VisuallyHidden,
} from '@mantine/core';
import { IconChevronDown, IconSearch, IconX } from '@tabler/icons-react';
import type { CSSProperties } from 'react';
import { notifications } from '@mantine/notifications';
import { useId, useMemo, useState } from 'react';
import { ColumnChooser } from '../components/ColumnChooser';
import { DataTable } from '../components/DataTable';
import { copyText } from '../components/Emails';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { usePref } from '../data/prefs';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { filterTableRows, type ColumnValues } from '../domain/columnFilters';
import { listValues } from '../domain/derive';
import { hallKey } from '../domain/stands';
import { emailsOf, todayDay } from '../domain/text';
import {
  ALL,
  NO_HANDLER,
  baseLeads,
  kpis,
  trackingRows,
  trackingYear,
  trackingYears,
  type TrackingFilter,
  type TrackingRow,
} from '../domain/tracking';
import { SavedTrackingViews } from './SavedTrackingViews';
import classes from './ListViews.module.css';
import toolbar from './TrackingToolbar.module.css';
import {
  DEFAULT_COLUMNS,
  FIXED_COLUMNS,
  PINNED_TRACKING_COLUMN,
  TRACKING_COLUMNS,
  selectedTrackingColumns,
} from './trackingColumns';

const rowBg = { red: 'var(--crm-red-bg)', amber: 'var(--crm-amber-bg)', green: undefined, closed: undefined } as const;

function Kpi({ value, label, tone }: { value: number; label: string; tone?: 'red' | 'amber' | 'green' }) {
  return (
    <Paper
      withBorder
      className={classes.kpi}
      data-tone={tone}
      style={{ '--signal': tone && `var(--crm-${tone})` } as CSSProperties}
    >
      <strong className={classes.kpiValue}>{value}</strong>
      <span className={classes.kpiLabel}>{label}</span>
    </Paper>
  );
}

export type TrackingTabFilters = Pick<TrackingFilter, 'status' | 'stage' | 'query'> & {
  hall: string;
  missingAmount: boolean;
  withoutNextYearLead: boolean;
  columnValues: ColumnValues;
};

export const defaultTrackingTabFilters: TrackingTabFilters = {
  status: 'open',
  stage: '',
  query: '',
  hall: '',
  missingAmount: false,
  withoutNextYearLead: false,
  columnValues: {},
};

export function TrackingPage({
  onOpenCompany,
  onQuickAction,
  filters,
  onFiltersChange,
}: {
  onOpenCompany: (code: number, year: number) => void;
  onQuickAction?: (code: number, year: number) => void;
  filters: TrackingTabFilters;
  onFiltersChange: (changes: Partial<TrackingTabFilters>) => void;
}) {
  const { state, error, data, derived } = useData();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  const [cols, setCols] = usePref('cols', DEFAULT_COLUMNS);
  const [prefYear, setYear] = usePref('year', 0);
  const [handler, setHandler] = usePref('handler', ALL);
  const [orange] = usePref('orange', 7);
  const [red] = usePref('red', 21);
  const { status: show, stage, columnValues, query, hall, missingAmount } = filters;

  const years = useMemo(() => trackingYears(derived.leads, data.lists), [data.lists, derived.leads]);
  const year = trackingYear(derived.leads, prefYear);
  const canCompareNextYear = years.includes(year + 1);
  const withoutNextYearLead = canCompareNextYear && filters.withoutNextYearLead;
  const handlers = [ALL, NO_HANDLER, ...listValues(data.lists, 'Χειριστής').filter((h) => !h.includes(','))];
  const stages = listValues(data.lists, 'Πορεία ενδιαφέροντος');
  const advancedCount = Number(Boolean(hall)) + Number(missingAmount) + Number(withoutNextYearLead);
  const today = todayDay();
  const halls = new Map(
    [...listValues(data.lists, 'Hall'), ...derived.leads.map((lead) => lead.row.hall ?? '')]
      .filter((name) => Boolean(hallKey(name)))
      .map((name) => [hallKey(name), name]),
  );

  const rows = useMemo(
    () =>
      trackingRows(
        derived.leads,
        { year, handler, status: show, stage, query, hall, missingAmount, withoutNextYearLead },
        today,
        orange,
        red,
      ),
    [derived.leads, year, handler, show, stage, query, hall, missingAmount, withoutNextYearLead, today, orange, red],
  );
  const base = useMemo(
    () => baseLeads(derived.leads, { year, handler, withoutNextYearLead }),
    [derived.leads, year, handler, withoutNextYearLead],
  );
  const k = kpis(rows, orange, red);
  const columns = useMemo(
    () =>
      selectedTrackingColumns(cols).map((c) =>
        c.key === 'Εταιρεία'
          ? {
              ...c,
              render: (r: TrackingRow) => {
                const location = [r.lead.row.hall, r.lead.row.stand].filter(Boolean).join(' · ');
                return (
                  <>
                    {r.lead.company ? (
                      <UnstyledButton
                        className={classes.companyName}
                        onClick={() => onOpenCompany(r.lead.code, r.lead.year)}
                      >
                        {r.lead.companyName}
                      </UnstyledButton>
                    ) : (
                      c.render(r)
                    )}
                    {location && (
                      <Text size="xs" c="dimmed" mt={3}>
                        <VisuallyHidden>Hall / Stand </VisuallyHidden>
                        {location}
                      </Text>
                    )}
                  </>
                );
              },
            }
          : c,
      ),
    [cols, onOpenCompany],
  );

  function copyAll() {
    const seen = new Set<string>(),
      out: string[] = [];
    for (const r of filterTableRows(rows, columns, columnValues))
      for (const e of emailsOf(r.lead.company?.email))
        if (!seen.has(e.toLowerCase())) {
          seen.add(e.toLowerCase());
          out.push(e);
        }
    if (!out.length)
      return void notifications.show({ color: 'red', message: 'Δεν υπάρχουν email στη λίστα που βλέπετε.' });
    void copyText(out.join('; '), `Αντιγράφηκαν ${out.length} email (χωρισμένα με «;» – για Bcc στο Outlook).`);
  }

  const activeFilters: { key: string; label: string; remove: () => void }[] = [];
  if (handler !== ALL) activeFilters.push({ key: 'handler', label: handler, remove: () => setHandler(ALL) });
  if (show !== 'all') {
    activeFilters.push({
      key: 'status',
      label: show === 'open' ? 'Μόνο ανοιχτά' : 'Κλειστά',
      remove: () => onFiltersChange({ status: 'all' }),
    });
  }
  if (stage) activeFilters.push({ key: 'stage', label: stage, remove: () => onFiltersChange({ stage: '' }) });
  if (query.trim()) {
    activeFilters.push({
      key: 'query',
      label: `Αναζήτηση: ${query.trim()}`,
      remove: () => onFiltersChange({ query: '' }),
    });
  }
  if (hall) {
    activeFilters.push({ key: 'hall', label: halls.get(hall) ?? hall, remove: () => onFiltersChange({ hall: '' }) });
  }
  if (missingAmount) {
    activeFilters.push({
      key: 'amount',
      label: 'Χωρίς συμφωνημένο ποσό',
      remove: () => onFiltersChange({ missingAmount: false }),
    });
  }
  if (withoutNextYearLead) {
    activeFilters.push({
      key: 'next-year',
      label: `Χωρίς lead το ${year + 1}`,
      remove: () => onFiltersChange({ withoutNextYearLead: false }),
    });
  }
  for (const column of columns) {
    const values = columnValues[column.key];
    if (!values?.length || (!column.filterValue && !column.sortValue)) continue;
    activeFilters.push({
      key: `column-${column.key}`,
      label: `${column.label}: ${values.length === 1 ? values[0] || '(Κενό)' : `${values.length} επιλογές`}`,
      remove: () =>
        onFiltersChange({
          columnValues: Object.fromEntries(Object.entries(columnValues).filter(([key]) => key !== column.key)),
        }),
    });
  }

  if (state === 'loading' || state === 'idle') return <Loading />;
  if (state === 'error') return <ErrorView message={error} onRetry={() => void store.load()} />;

  return (
    <div className={classes.view}>
      <Paper withBorder radius="md" className={toolbar.panel}>
        <div className={toolbar.top}>
          <SavedTrackingViews
            current={{
              year,
              handler,
              status: show,
              stage,
              query,
              hall,
              missingAmount,
              withoutNextYearLead,
              columnValues,
              columns: cols,
            }}
            onApply={(view) => {
              setYear(view.year);
              setHandler(view.handler);
              setCols(view.columns);
              onFiltersChange({
                status: view.status,
                stage: view.stage,
                query: view.query,
                hall: view.hall ?? '',
                missingAmount: view.missingAmount ?? false,
                withoutNextYearLead: view.withoutNextYearLead ?? false,
                columnValues: view.columnValues,
              });
            }}
          />
          <div className={toolbar.actions}>
            <Button
              variant={advancedCount ? 'light' : 'default'}
              size="sm"
              aria-expanded={moreOpen}
              aria-controls={moreId}
              onClick={() => setMoreOpen((open) => !open)}
              rightSection={<IconChevronDown size={16} aria-hidden className={toolbar.chevron} />}
            >
              Περισσότερα φίλτρα
              {advancedCount > 0 && (
                <Badge ml="xs" size="sm" variant="filled">
                  {advancedCount}
                </Badge>
              )}
            </Button>
            <ColumnChooser
              all={TRACKING_COLUMNS.map((c) => c.key)}
              selected={cols}
              fixed={FIXED_COLUMNS}
              defaults={DEFAULT_COLUMNS}
              onChange={(next) => {
                setCols(next);
                onFiltersChange({
                  columnValues: Object.fromEntries(Object.entries(columnValues).filter(([key]) => next.includes(key))),
                });
              }}
            />
            <Button variant="default" onClick={copyAll}>
              Αντιγραφή email
            </Button>
          </div>
        </div>
        <div className={toolbar.filters}>
          <NativeSelect
            label="Χρονιά"
            data={[...new Set([...years, year])].sort((a, b) => a - b).map(String)}
            value={String(year)}
            onChange={(event) => {
              setYear(Number(event.currentTarget.value));
              onFiltersChange({ withoutNextYearLead: false });
            }}
          />
          <NativeSelect
            label="Χειριστής"
            data={[...new Set([...handlers, handler])]}
            value={handler}
            onChange={(event) => setHandler(event.currentTarget.value)}
          />
          <NativeSelect
            label="Εμφάνιση"
            value={show}
            onChange={(event) => {
              const value = event.currentTarget.value;
              onFiltersChange({ status: value === 'closed' || value === 'all' ? value : 'open' });
            }}
            data={[
              { value: 'open', label: 'Μόνο ανοιχτά' },
              { value: 'closed', label: 'Κλειστά' },
              { value: 'all', label: 'Όλα' },
            ]}
          />
          <NativeSelect
            label="Πορεία ενδιαφέροντος"
            value={stage}
            onChange={(event) => onFiltersChange({ stage: event.currentTarget.value })}
            data={[{ value: '', label: 'Όλες' }, ...new Set([...stages, stage].filter(Boolean))]}
          />
          <TextInput
            leftSection={<IconSearch size={16} aria-hidden />}
            label="Αναζήτηση"
            type="search"
            placeholder="εταιρεία, επαφή, τηλέφωνο, σημείωση…"
            value={query}
            onChange={(event) => onFiltersChange({ query: event.currentTarget.value })}
          />
        </div>
        <Collapse expanded={moreOpen} id={moreId}>
          <div className={toolbar.extra}>
            <NativeSelect
              label="Περίπτερο"
              value={hall}
              data={[
                { value: '', label: 'Όλα' },
                ...Array.from(halls, ([value, label]) => ({ value, label })),
                ...(hall && !halls.has(hall) ? [{ value: hall, label: hall }] : []),
              ]}
              onChange={(event) => onFiltersChange({ hall: event.currentTarget.value })}
            />
            <Checkbox
              label="Χωρίς συμφωνημένο ποσό"
              checked={missingAmount}
              onChange={(event) => onFiltersChange({ missingAmount: event.currentTarget.checked })}
            />
            {canCompareNextYear && (
              <Button
                variant={withoutNextYearLead ? 'filled' : 'default'}
                aria-pressed={withoutNextYearLead}
                onClick={() =>
                  onFiltersChange(
                    withoutNextYearLead ? { withoutNextYearLead: false } : { withoutNextYearLead: true, status: 'all' },
                  )
                }
              >
                Χωρίς lead το {year + 1}
              </Button>
            )}
          </div>
        </Collapse>
      </Paper>

      <Group gap="xs" role="group" aria-label="Ενεργά φίλτρα">
        <Badge variant="outline" aria-label={`Χρονιά ${year}`}>
          {year}
        </Badge>
        {activeFilters.map(({ key, label, remove }) => (
          <Badge
            key={key}
            variant="light"
            classNames={{ root: toolbar.activeFilter, label: toolbar.filterLabel }}
            rightSection={
              <ActionIcon
                size={20}
                variant="subtle"
                color="inherit"
                aria-label={`Αφαίρεση φίλτρου ${label}`}
                onClick={remove}
              >
                <IconX size={13} aria-hidden />
              </ActionIcon>
            }
          >
            {label}
          </Badge>
        ))}
      </Group>

      <div className={classes.kpis} aria-live="polite">
        <Kpi value={k.overdue} label={`Πάνω από ${red} ημ. χωρίς επαφή`} tone="red" />
        <Kpi value={k.never} label="Καμία επαφή ακόμα" tone="red" />
        <Kpi value={k.soon} label={`Θέλουν επαφή σύντομα (${orange}+ ημ.)`} tone="amber" />
        <Kpi value={k.recent} label="Πρόσφατη επαφή" tone="green" />
        <Kpi value={k.total} label="Σύνολο στη λίστα" />
      </div>

      <div className={classes.pipeline} role="group" aria-labelledby="pipe-label">
        <span className={classes.pipelineLabel} id="pipe-label">
          Pipeline {year}:
        </span>
        {stages.map((value) => (
          <UnstyledButton
            key={value}
            className={classes.stage}
            aria-pressed={stage === value}
            onClick={() => onFiltersChange({ stage: stage === value ? '' : value })}
          >
            {value}
            <b>{base.filter((lead) => lead.stage === value).length}</b>
          </UnstyledButton>
        ))}
      </div>

      {rows.length === 0 ? (
        <Empty
          title="Δεν υπάρχουν leads με αυτά τα φίλτρα"
          description="Αλλάξτε χρονιά, χειριστή ή «Εμφάνιση: Όλα», ή καθαρίστε την αναζήτηση."
        />
      ) : (
        <DataTable<TrackingRow>
          id="trk"
          pinnedColumn={PINNED_TRACKING_COLUMN}
          caption={`Παρακολούθηση leads ${year}`}
          columns={columns}
          filterState={{ values: columnValues, onChange: (values) => onFiltersChange({ columnValues: values }) }}
          rows={rows}
          rowKey={(r) => r.lead.id}
          leading={
            onQuickAction
              ? {
                  label: 'Νέα ενέργεια',
                  render: ({ lead }) =>
                    lead.company && (
                      <Button
                        size="compact-xs"
                        aria-label={`Νέα ενέργεια για ${lead.companyName}, ${lead.year}`}
                        onClick={() => onQuickAction(lead.code, lead.year)}
                      >
                        + Ενέργεια
                      </Button>
                    ),
                }
              : undefined
          }
          rowAction={(r) => (r.lead.company ? () => onOpenCompany(r.lead.code, r.lead.year) : undefined)}
          rowStyle={(r) => {
            const background = r.lead.open ? rowBg[r.signal] : undefined;
            return background ? ({ background, '--crm-table-row-bg': background } as CSSProperties) : undefined;
          }}
        />
      )}
    </div>
  );
}
