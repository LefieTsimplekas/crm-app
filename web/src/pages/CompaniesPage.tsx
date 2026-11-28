import { Button, TextInput, UnstyledButton } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { DataTable, type Column } from '../components/DataTable';
import { Emails, copyText } from '../components/Emails';
import { Empty, ErrorView, Loading } from '../components/StateViews';
import { store } from '../data/store';
import { useData } from '../data/useData';
import { filterTableRows, type ColumnValues } from '../domain/columnFilters';
import { countryOf } from '../domain/countries';
import { emailsOf, norm } from '../domain/text';
import classes from './ListViews.module.css';
import type { Company } from '../domain/types';

export function CompaniesPage({ onOpen }: { onOpen: (code: number) => void }) {
  const { state, error, derived } = useData();
  const [columnValues, setColumnValues] = useState<ColumnValues>({});
  const [query, setQuery] = useState('');
  const needle = norm(query);
  const country = (company: Company) => countryOf(company.row.country ?? '')?.label ?? company.row.country;
  const latestYear = (company: Company) => company.leads.reduce((year, lead) => Math.max(year, lead.year), 0);
  const rows = [...derived.companies.values()]
    .filter((c) =>
      norm([c.code, c.name, c.row.sector, country(c), c.person, c.phone, c.email].join(' ')).includes(needle),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const columns: Column<Company>[] = [
    { key: 'code', label: 'Κωδ.', align: 'right', sortValue: (c) => c.code, render: (c) => c.code },
    {
      key: 'name',
      label: 'Εταιρεία',
      sortValue: (c) => c.name,
      render: (c) => (
        <UnstyledButton className={classes.companyName} onClick={() => onOpen(c.code)}>
          {c.name}
        </UnstyledButton>
      ),
    },
    { key: 'sector', label: 'Κλάδος', sortValue: (c) => c.row.sector, render: (c) => c.row.sector },
    { key: 'country', label: 'Χώρα', sortValue: country, render: country },
    { key: 'contact', label: 'Επαφή', sortValue: (c) => c.person, render: (c) => c.person },
    { key: 'phone', label: 'Τηλέφωνο', noWrap: true, sortValue: (c) => c.phone, render: (c) => c.phone },
    { key: 'email', label: 'Email', sortValue: (c) => c.email, render: (c) => <Emails value={c.email} /> },
    {
      key: 'lead-count',
      label: 'Χρονιές lead',
      align: 'right',
      sortValue: (c) => c.leads.length,
      render: (c) => c.leads.length,
    },
    {
      key: 'latest-year',
      label: 'Τελευταία χρονιά',
      align: 'right',
      sortValue: (c) => latestYear(c) || null,
      render: (c) => latestYear(c) || '',
    },
  ];

  const visible = filterTableRows(rows, columns, columnValues);

  function copyAll() {
    const addresses = new Map(
      visible.flatMap((row) => emailsOf(row.email)).map((email) => [email.toLowerCase(), email]),
    );
    if (!addresses.size) {
      notifications.show({ color: 'red', message: 'Δεν υπάρχουν email στη λίστα που βλέπετε.' });
      return;
    }
    void copyText([...addresses.values()].join('; '), `Αντιγράφηκαν ${addresses.size} email.`);
  }

  if (state === 'loading' || state === 'idle') return <Loading />;
  if (state === 'error') return <ErrorView message={error} onRetry={() => void store.load()} />;

  return (
    <div className={classes.view}>
      <div className={classes.filters}>
        <TextInput
          className={classes.search}
          label="Αναζήτηση εταιρείας"
          type="search"
          placeholder="όνομα, κωδικός, επαφή, κλάδος…"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <span className={classes.count} aria-live="polite">
          {visible.length} εταιρείες
        </span>
        <Button variant="default" onClick={copyAll}>
          Αντιγραφή email
        </Button>
      </div>
      {rows.length ? (
        <DataTable
          id="companies"
          caption="Εταιρείες"
          columns={columns}
          filterState={{ values: columnValues, onChange: setColumnValues }}
          rows={rows}
          rowKey={(c) => c.code}
          rowAction={(c) => () => onOpen(c.code)}
        />
      ) : (
        <Empty title={needle ? 'Δεν βρέθηκαν εταιρείες με αυτή την αναζήτηση' : 'Δεν υπάρχουν διαθέσιμες εταιρείες'} />
      )}
    </div>
  );
}
