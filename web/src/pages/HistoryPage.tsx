import { NativeSelect, TextInput, UnstyledButton } from '@mantine/core';
import { useState } from 'react';
import { DataTable, type Column } from '../components/DataTable';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { listValues } from '../domain/derive';
import { formatDay, norm } from '../domain/text';
import classes from './ListViews.module.css';
import type { Action } from '../domain/types';

const PAGE_SIZE = 100;

const textColumn = (label: string, get: (action: Action) => string): Column<Action> => ({
  key: label,
  label,
  render: get,
  sortValue: (action) => get(action) || null,
});

export function HistoryPage({ onOpenCompany }: { onOpenCompany: (code: number, year?: number) => void }) {
  const { state, error, data, derived } = useData();
  const [year, setYear] = useState('');
  const [handler, setHandler] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  if (state === 'loading' || state === 'idle') return <Loading />;
  if (state === 'error') return <ErrorView message={error} onRetry={() => void store.load()} />;

  const years = new Set(listValues(data.lists, 'Χρονιά').map(Number).filter(Boolean));
  derived.leads.forEach((lead) => lead.year && years.add(lead.year));
  derived.actions.forEach((action) => action.year && years.add(action.year));
  const handlers = listValues(data.lists, 'Χειριστής').filter((value) => !value.includes(','));
  const types = listValues(data.lists, 'Τύπος ενέργειας');
  const query = norm(search);
  const handlerQuery = norm(handler);
  const actions = derived.actions
    .filter((action) => {
      const searchText = [action.companyName, action.description, action.type, action.handler, formatDay(action.day)];
      return (
        (!year || action.year === Number(year)) &&
        (!handlerQuery || norm(action.handler).includes(handlerQuery)) &&
        (!type || action.type === type) &&
        (!query || norm(searchText.join(' ')).includes(query))
      );
    })
    .sort((a, b) => b.day - a.day || b.id - a.id);
  const companyAction = (action: Action) =>
    derived.companies.has(action.code) ? () => onOpenCompany(action.code, action.year || undefined) : undefined;
  const columns: Column<Action>[] = [
    {
      key: 'Ημερομηνία',
      label: 'Ημερομηνία',
      noWrap: true,
      render: (action) => formatDay(action.day),
      filterValue: (action) => formatDay(action.day),
      sortValue: (action) => action.day || null,
    },
    {
      ...textColumn('Εταιρεία', (action) => action.companyName),
      minWidth: 160,
      render: (action) => {
        const open = companyAction(action);
        return open ? (
          <UnstyledButton className={classes.companyName} onClick={open}>
            {action.companyName}
          </UnstyledButton>
        ) : (
          action.companyName
        );
      },
    },
    {
      key: 'Χρονιά',
      label: 'Χρονιά',
      align: 'right',
      render: (action) => action.year || '',
      sortValue: (action) => action.year || null,
    },
    textColumn('Τύπος', (action) => action.type),
    {
      ...textColumn('Περιγραφή', (action) => action.description),
      minWidth: 220,
      render: (action) => <span style={{ whiteSpace: 'pre-wrap' }}>{action.description}</span>,
    },
    textColumn('Χειριστής', (action) => action.handler),
  ];

  return (
    <div className={classes.view}>
      <div className={classes.filters}>
        <NativeSelect
          label="Χρονιά lead"
          data={[{ value: '', label: 'Όλες' }, ...[...years].sort((a, b) => a - b).map(String)]}
          value={year}
          onChange={(event) => {
            setYear(event.currentTarget.value);
            setPage(1);
          }}
        />
        <NativeSelect
          label="Χειριστής"
          data={[{ value: '', label: 'Όλοι' }, ...new Set(handlers)]}
          value={handler}
          onChange={(event) => {
            setHandler(event.currentTarget.value);
            setPage(1);
          }}
        />
        <NativeSelect
          label="Τύπος"
          data={[{ value: '', label: 'Όλοι' }, ...new Set(types)]}
          value={type}
          onChange={(event) => {
            setType(event.currentTarget.value);
            setPage(1);
          }}
        />
        <TextInput
          className={classes.search}
          label="Αναζήτηση"
          type="search"
          placeholder="εταιρεία, περιγραφή, ημερομηνία…"
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            setPage(1);
          }}
        />
        <span className={classes.count} aria-live="polite">
          {actions.length} ενέργειες
        </span>
      </div>
      {actions.length ? (
        <DataTable
          id="his"
          caption="Ιστορικό ενεργειών"
          columns={columns}
          rows={actions}
          pagination={{ page, size: PAGE_SIZE, onChange: setPage }}
          rowKey={(action) => action.id}
          rowAction={companyAction}
        />
      ) : (
        <Empty title="Καμία ενέργεια με αυτά τα φίλτρα." />
      )}
    </div>
  );
}
