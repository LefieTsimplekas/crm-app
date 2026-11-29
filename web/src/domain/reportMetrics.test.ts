import { expect, it } from 'vitest';
import { derive } from './derive';
import { fixture } from './fixtures';
import { buildReport, reportRange } from './report';
import {
  buildOriginStageMatrix,
  companiesByReportOrigin,
  measureReport,
  reportOrigins,
  type ReportMetric,
} from './reportMetrics';

const base: ReportMetric = {
  id: 'test',
  label: 'Μέτρηση',
  source: 'leads',
  calculation: 'sqm',
  grouping: 'total',
  hall: 'HALL 12',
  stage: '',
  type: '',
  exhibitorsOnly: true,
};

const dataset = fixture();
const derived = derive(dataset);
const now = new Date('2026-11-22T12:00:00Z');
const report = (year: number, handler = '') =>
  buildReport(derived, dataset.lists, { ...reportRange('30', now), now, year, handler, threshold: 21 });

it('αθροίζει επιβεβαιωμένα τετραγωνικά μόνο στο επιλεγμένο Hall και στη χρονιά', () => {
  expect(measureReport(base, report(2026), '').total).toBe(16);
  expect(measureReport(base, report(2027), '').total).toBe(0);
  expect(measureReport({ ...base, hall: 'HALL 13' }, report(2026), '').total).toBe(0);
});

it('μετρά τις ενέργειες της περιόδου ανά χειριστή και διακρίνει τις μοναδικές εταιρείες', () => {
  const metric: ReportMetric = {
    ...base,
    source: 'actions',
    calculation: 'count',
    grouping: 'handler',
    type: 'Τηλέφωνο',
  };
  expect(measureReport(metric, report(2027), '')).toEqual({
    total: 1,
    groups: [{ label: 'Katerina Benaki', value: 1 }],
  });
  expect(measureReport({ ...metric, calculation: 'companies', type: '' }, report(2027), '').total).toBe(1);
  expect(measureReport(metric, report(2027, 'Eleftherios Tsimplekas'), 'Eleftherios Tsimplekas').total).toBe(0);
});

it('διασταυρώνει την προέλευση και το στάδιο για τη χρονιά και τον χειριστή της αναφοράς', () => {
  const data = fixture();
  data.lists['Προέλευση'] = ['Φόρμα', 'Παλιά προέλευση'];
  data.leads[1].source = '  Φόρμα ';
  data.leads.push({ ...data.leads[1], id: 14, source: 'φόρμα', stage: 'Παλιό στάδιο' });
  const selection = { ...reportRange('7', now), now, year: 2027, handler: 'Eleftherios Tsimplekas', threshold: 21 };

  const matrix = buildOriginStageMatrix(buildReport(derive(data), data.lists, selection).yearLeads, data.lists);
  const labels = matrix.columns.map(({ label }) => label);
  expect(labels).toContain('Εξέλιξη σε εκθέτη');
  expect(labels).toContain('Ακύρωση ενδιαφέροντος');
  expect(labels).toContain('Παλιό στάδιο');
  expect(matrix.rows.map(({ label, total }) => [label, total])).toEqual([
    ['Φόρμα', 2],
    ['Χωρίς προέλευση', 1],
  ]);
  expect(matrix.rows[0].counts[labels.indexOf('Ζεστό ενδιαφέρον')]).toBe(1);
  expect(matrix.rows[0].counts[labels.indexOf('Παλιό στάδιο')]).toBe(1);
  expect(matrix.rows[1].counts[labels.indexOf('Χωρίς στάδιο')]).toBe(1);
  expect(matrix.columns.map(({ total }) => total)).toEqual(
    matrix.rows[0].counts.map((count, i) => count + matrix.rows[1].counts[i]),
  );
  expect(matrix.total).toBe(3);

  const filtered = buildReport(derive(data), data.lists, { ...selection, handler: 'Katerina Benaki' });
  expect(buildOriginStageMatrix(filtered.yearLeads, data.lists).rows).toHaveLength(1);
});

it('εφαρμόζει τη σειρά και την απόκρυψη στηλών πριν από τον υπολογισμό των συνόλων', () => {
  const matrix = buildOriginStageMatrix(report(2027).yearLeads, dataset.lists, {
    order: ['οικονομική πρόταση', 'ζεστό ενδιαφέρον', 'παλιό στάδιο'],
    hidden: [''],
  });
  expect(matrix.columns.slice(0, 2).map(({ label }) => label)).toEqual(['Οικονομική πρόταση', 'Ζεστό ενδιαφέρον']);
  expect(matrix.allColumns.some(({ key }) => key === '')).toBe(true);
  expect(matrix.columns.some(({ key }) => key === '')).toBe(false);
  expect(matrix.rows[0].counts.slice(0, 2)).toEqual([0, 1]);
  expect(matrix.rows[0].total).toBe(1);
  expect(matrix.total).toBe(1);
});

it('συνδυάζει προελεύσεις, κρατά μία γραμμή ανά εταιρεία και συγκεντρώνει τα email των επαφών', () => {
  const data = fixture();
  data.lists['Προέλευση'] = ['Φόρμα', 'Σύσταση'];
  data.leads[1].source = 'Φόρμα';
  data.leads[2].source = 'Σύσταση';
  data.leads[0].source = 'Παλιά προέλευση';
  data.leads.push({ ...data.leads[1], id: 14, source: 'σύσταση' });
  data.contacts[2].email = null;
  data.contacts.push({ ...data.contacts[0], id: 4, email: 'LI@GOODWE.COM' });
  const derived = derive(data);
  const origins = reportOrigins(derived.leads, data.lists);
  const report = buildReport(derived, data.lists, {
    ...reportRange('7', now),
    now,
    year: 2027,
    handler: '',
    threshold: 21,
  });

  expect(companiesByReportOrigin(report.yearLeads, origins, [])).toEqual([]);
  expect(companiesByReportOrigin(report.yearLeads, origins, ['παλιά προέλευση'])).toEqual([]);
  const rows = companiesByReportOrigin(report.yearLeads, origins, ['φόρμα', 'σύσταση']);
  expect(rows).toHaveLength(2);
  expect(rows.find(({ code }) => code === 1)).toEqual({
    code: 1,
    name: 'GOODWE',
    origins: ['Φόρμα', 'Σύσταση'],
    emails: ['li@goodwe.com', 'anna@goodwe.com'],
  });
  expect(rows.find(({ code }) => code === 2)?.emails).toEqual([]);
});
