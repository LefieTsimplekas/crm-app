import { describe, expect, it } from 'vitest';
import { columnValue, filterTableRows, type FilterColumn } from './columnFilters';

const rows = [
  { stage: 'Νέο', hall: '12', date: 12, label: '10/02/2027', count: 0 },
  { stage: 'Νέο', hall: '13', date: 20, label: '18/02/2027', count: 2 },
  { stage: 'Εκθέτης', hall: '13', date: 20, label: '18/02/2027', count: 1 },
  { stage: 'Εκθέτης', hall: null, date: 0, label: '', count: 0 },
];
const columns: FilterColumn<(typeof rows)[number]>[] = [
  { key: 'stage', sortValue: (row) => row.stage },
  { key: 'hall', sortValue: (row) => row.hall },
  { key: 'date', sortValue: (row) => row.date, filterValue: (row) => row.label },
  { key: 'count', sortValue: (row) => row.count },
];

describe('φίλτρα στηλών', () => {
  it('συνδυάζει τιμές της ίδιας στήλης και περιορίζει τα αποτελέσματα όταν φιλτράρεται δεύτερη στήλη', () => {
    expect(filterTableRows(rows, columns, { hall: ['13', ''], stage: ['Εκθέτης'] })).toEqual(rows.slice(2));
  });

  it('χρησιμοποιεί την εμφανιζόμενη τιμή και διακρίνει τα κενά από το μηδέν', () => {
    expect(columnValue(columns[2], rows[0])).toBe('10/02/2027');
    expect(filterTableRows(rows, columns, { count: ['0'], hall: [''] })).toEqual([rows[3]]);
  });

  it('αγνοεί φίλτρα σε μη ορατές στήλες και κενές επιλογές', () => {
    expect(filterTableRows(rows, columns.slice(0, 1), { hall: ['13'], stage: [] })).toBe(rows);
  });
});
