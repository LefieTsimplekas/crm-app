import { expect, it } from 'vitest';
import { derive } from './derive';
import { fixture } from './fixtures';
import { buildReport, reportRange } from './report';
import { measureReport, type ReportMetric } from './reportMetrics';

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
