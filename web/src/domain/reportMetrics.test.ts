import { expect, it } from 'vitest';
import { derive } from './derive';
import { fixture } from './fixtures';
import { buildReport, reportRange } from './report';
import { buildOriginStageMatrix, measureReport, type ReportMetric } from './reportMetrics';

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
