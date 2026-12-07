import { Button, Checkbox, Fieldset, Group, NativeSelect, Paper, TextInput, UnstyledButton } from '@mantine/core';
import type { CSSProperties } from 'react';
import { notifications } from '@mantine/notifications';
import { useMemo, useState } from 'react';
import { ColumnChooser } from '../components/ColumnChooser';
import { DataTable } from '../components/DataTable';
import { copyText } from '../components/Emails';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { usePref } from '../data/prefs';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { filterTableRows, type ColumnValues } from '../domain/columnFilters';
import { listValues } from '../domain/derive';
import { emailsOf, handlerParts, norm, todayDay } from '../domain/text';
import {
  ALL,
  NO_HANDLER,
  baseLeads,
  kpis,
  trackingRows,
  type TrackingFilter,
  type TrackingRow,
} from '../domain/tracking';
import classes from './ListViews.module.css';
import { DEFAULT_COLUMNS, FIXED_COLUMNS, TRACKING_COLUMNS } from './trackingColumns';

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

export function TrackingPage({
  onOpenCompany,
  onQuickAction,
}: {
  onOpenCompany: (code: number) => void;
  onQuickAction?: (code: number, year: number) => void;
}) {
  const { state, error, data, derived } = useData();
  const [cols, setCols] = usePref('cols', DEFAULT_COLUMNS);
  const [prefYear, setYear] = usePref('year', 0);
  const [legacyHandler] = usePref('handler', ALL);
  const legacySelection = useMemo(() => (legacyHandler === ALL ? ALL : [legacyHandler]), [legacyHandler]);
  const [selection, setSelection] = usePref('trackingHandlers', legacySelection);
  const [orange] = usePref('orange', 7);
  const [red] = usePref('red', 21);
  const [show, setShow] = useState<TrackingFilter['status']>('open');
  const [stage, setStage] = useState('');
  const [columnValues, setColumnValues] = useState<ColumnValues>({});
  const [query, setQuery] = useState('');

  const years = useMemo(() => {
    const s = new Set<number>(listValues(data.lists, 'Χρονιά').map(Number).filter(Boolean));
    derived.leads.forEach((l) => l.year && s.add(l.year));
    return [...s].sort();
  }, [data.lists, derived.leads]);
  const latestWithLeads = derived.leads.reduce((mx, l) => Math.max(mx, l.year), 0);
  const year = prefYear || latestWithLeads || new Date().getFullYear();
  const handlerOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const name of [
      ...listValues(data.lists, 'Χειριστής').flatMap(handlerParts),
      ...derived.leads.flatMap((lead) => handlerParts(lead.handler)),
      ...(selection === ALL ? [] : selection),
    ]) {
      const key = norm(name);
      if (key !== norm(ALL) && key !== norm(NO_HANDLER) && !names.has(key)) names.set(key, name);
    }
    return [...names.values(), NO_HANDLER];
  }, [data.lists, derived.leads, selection]);
  const selectedNames = new Set(selection === ALL ? [] : selection.map(norm));
  const picked = selection === ALL ? handlerOptions : handlerOptions.filter((name) => selectedNames.has(norm(name)));
  const allPicked = picked.length === handlerOptions.length;
  const stages = listValues(data.lists, 'Πορεία ενδιαφέροντος');
  const today = todayDay();

  const rows = useMemo(
    () => trackingRows(derived.leads, { year, handlers: selection, status: show, stage, query }, today, orange, red),
    [derived.leads, year, selection, show, stage, query, today, orange, red],
  );
  const base = useMemo(() => baseLeads(derived.leads, { year, handlers: selection }), [derived.leads, year, selection]);
  const k = kpis(rows, orange, red);
  const columns = useMemo(
    () =>
      cols
        .map((c) => TRACKING_COLUMNS.find((x) => x.key === c))
        .filter((c): c is (typeof TRACKING_COLUMNS)[number] => !!c)
        .map((c) =>
          c.key === 'Εταιρεία'
            ? {
                ...c,
                render: (r: TrackingRow) =>
                  r.lead.company ? (
                    <UnstyledButton className={classes.companyName} onClick={() => onOpenCompany(r.lead.code)}>
                      {r.lead.companyName}
                    </UnstyledButton>
                  ) : (
                    c.render(r)
                  ),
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

  if (state === 'loading' || state === 'idle') return <Loading />;
  if (state === 'error') return <ErrorView message={error} onRetry={() => void store.load()} />;

  return (
    <div className={classes.view}>
      <div className={classes.filters}>
        <NativeSelect
          label="Χρονιά"
          data={[...new Set([...years, year])].sort((a, b) => a - b).map(String)}
          value={String(year)}
          onChange={(event) => setYear(Number(event.currentTarget.value))}
        />
        <NativeSelect
          label="Εμφάνιση"
          value={show}
          onChange={(event) => {
            const value = event.currentTarget.value;
            setShow(value === 'closed' || value === 'all' ? value : 'open');
          }}
          data={[
            { value: 'open', label: 'Μόνο ανοιχτά' },
            { value: 'closed', label: 'Κλειστά' },
            { value: 'all', label: 'Όλα' },
          ]}
        />
        <TextInput
          className={classes.search}
          label="Αναζήτηση"
          type="search"
          placeholder="εταιρεία, επαφή, τηλέφωνο, σημείωση…"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <ColumnChooser
          all={TRACKING_COLUMNS.map((c) => c.key)}
          selected={cols}
          fixed={FIXED_COLUMNS}
          defaults={DEFAULT_COLUMNS}
          onChange={(next) => {
            setCols(next);
            setColumnValues((current) =>
              Object.fromEntries(Object.entries(current).filter(([key]) => next.includes(key))),
            );
          }}
        />
        <Button variant="default" onClick={copyAll}>
          Αντιγραφή email
        </Button>
      </div>

      <Fieldset legend="Χειριστές" py="xs" className={classes.handlers}>
        <Group gap="sm">
          <Checkbox
            size="xs"
            label="Όλοι"
            checked={allPicked}
            indeterminate={!allPicked && picked.length > 0}
            onChange={(event) => setSelection(event.currentTarget.checked ? ALL : [])}
          />
          {handlerOptions.map((name) => (
            <Checkbox
              key={name}
              size="xs"
              label={name}
              checked={picked.includes(name)}
              onChange={(event) => {
                const next = event.currentTarget.checked ? [...picked, name] : picked.filter((value) => value !== name);
                setSelection(next.length === handlerOptions.length ? ALL : next);
              }}
            />
          ))}
        </Group>
      </Fieldset>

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
            onClick={() => setStage(stage === value ? '' : value)}
          >
            {value}
            <b>{base.filter((lead) => lead.stage === value).length}</b>
          </UnstyledButton>
        ))}
      </div>

      {rows.length === 0 ? (
        <Empty
          title="Δεν υπάρχουν leads με αυτά τα φίλτρα"
          description="Ελέγξτε τους επιλεγμένους χειριστές, τη χρονιά και την εμφάνιση ή καθαρίστε την αναζήτηση."
        />
      ) : (
        <DataTable<TrackingRow>
          id="trk"
          caption={`Παρακολούθηση leads ${year}`}
          columns={columns}
          filterState={{ values: columnValues, onChange: setColumnValues }}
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
          rowAction={(r) => (r.lead.company ? () => onOpenCompany(r.lead.code) : undefined)}
          rowStyle={(r) => (r.lead.open && rowBg[r.signal] ? { background: rowBg[r.signal] } : undefined)}
        />
      )}
    </div>
  );
}
