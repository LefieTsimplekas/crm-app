import { describe, expect, it } from 'vitest';
import { selectedTrackingColumns, PINNED_TRACKING_COLUMN } from '../pages/trackingColumns';
import { derive } from './derive';
import { exhibitorSheets, hallRevenueSheets, trackingSheets } from './excelExport';
import { fixture } from './fixtures';
import { signalOf } from './tracking';

const leads = derive(fixture()).leads;

describe('στοχευμένες εξαγωγές Excel', () => {
  it('εξάγει τα φιλτραρισμένα leads στη σειρά γραμμών και στηλών του πίνακα', () => {
    const [exhibitor, other] = leads;
    const rows = [
      { ...exhibitor, companyName: 'Demo 2', handler: 'Α', lastDay: 20_000 },
      { ...exhibitor, companyName: 'Demo 10', handler: 'Α', lastDay: 20_000 },
      { ...other, companyName: 'Demo 20', handler: 'Β' },
    ].map((lead) => ({ lead, ...signalOf(lead, 0, 7, 21) }));
    const columns = selectedTrackingColumns(['Χειριστής', 'Εταιρεία', 'Τελευταία επαφή']);
    const [sheet] = trackingSheets(rows, columns, { Χειριστής: ['Α'] }, PINNED_TRACKING_COLUMN, {
      key: 'Εταιρεία',
      dir: -1,
    });
    expect(sheet.data[0]).toEqual(['Εταιρεία', 'Χειριστής', 'Τελευταία επαφή']);
    expect(sheet.data.slice(1).map(([name]) => name)).toEqual(['Demo 10', 'Demo 2']);
    expect(sheet.data[1][2]).toBeInstanceOf(Date);
    expect(trackingSheets(rows, columns, { Χειριστής: ['Γ'] }, PINNED_TRACKING_COLUMN)).toEqual([]);
  });

  it('χρησιμοποιεί μόνο τους επιβεβαιωμένους εκθέτες της χρονιάς και διατηρεί το μηδενικό ποσό', () => {
    const winner = leads.find((lead) => lead.id === 10);
    if (!winner) throw new Error('Λείπει ο επιβεβαιωμένος εκθέτης από το fixture.');
    const entries = [
      { ...winner, row: { ...winner.row, agreed_amount: 2500.25 } },
      { ...winner, id: 20, row: { ...winner.row, hall: 'Περίπτερο 12', agreed_amount: 0 } },
      { ...winner, id: 21, row: { ...winner.row, hall: null, agreed_amount: null } },
      { ...winner, id: 22, year: 2027, row: { ...winner.row, agreed_amount: 800 } },
      { ...winner, id: 23, won: false, row: { ...winner.row, agreed_amount: 800 } },
    ];
    const [exhibitors] = exhibitorSheets(entries, 2026);
    expect(exhibitors.data).toHaveLength(4);
    expect(exhibitors.data[0]).toContain('Κύρια επαφή');
    expect(exhibitorSheets(entries, 2025)).toEqual([]);
    const [summary, detail] = hallRevenueSheets(entries, 2026);
    expect(summary.data.at(-1)).toEqual([2026, 'Σύνολο', 3, { value: 2500.25, format: '#,##0.00' }, 1]);
    expect(detail.data.slice(1).map((row) => row.slice(-2))).toEqual([
      [{ value: 2500.25, format: '#,##0.00' }, 'Όχι'],
      [{ value: 0, format: '#,##0.00' }, 'Όχι'],
      [null, 'Ναι'],
    ]);
  });
});
