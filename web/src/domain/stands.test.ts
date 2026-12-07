import { describe, expect, it } from 'vitest';
import { derive } from './derive';
import { fixture } from './fixtures';
import { bookingLabel, confirmedRevenue, hallKey, standNames, type StandBooking } from './stands';
import { dayFromISO } from './text';
import { ALL, trackingRows } from './tracking';

describe('κρατήσεις stand', () => {
  it('διαβάζει τους χωριστούς κωδικούς παλιού lead και ενώνει τις ονομασίες περιπτέρου', () => {
    expect(standNames(' C01 / C02, C03 ')).toEqual(['C01', 'C02', 'C03']);
    expect(hallKey('Περίπτερο 13')).toBe(hallKey('HALL 13'));
  });

  it('σημαίνει μια κράτηση ως ληγμένη από την επόμενη ημέρα', () => {
    const booking: StandBooking = {
      id: 1,
      lead_id: 1,
      year: 2027,
      hall: 'Hall 13',
      hall_key: '13',
      stand: 'A15',
      stand_key: 'a15',
      status: 'held',
      expires_on: '2026-12-30',
      version: 1,
    };
    expect(bookingLabel(booking, dayFromISO('2026-12-30'))).toBe('Σε κράτηση');
    expect(bookingLabel(booking, dayFromISO('2026-12-31'))).toBe('Κράτηση που έληξε');
    expect(bookingLabel({ ...booking, status: 'confirmed' }, dayFromISO('2026-12-31'))).toBe('Επιβεβαιωμένο');
  });
});

describe('οικονομική εικόνα και φίλτρα', () => {
  it('αθροίζει ποσά μόνο επιβεβαιωμένων leads της χρονιάς και διακρίνει μηδέν από κενό', () => {
    const leads = derive(fixture()).leads;
    const winner = leads.find((lead) => lead.id === 10);
    if (!winner) throw new Error('Λείπει ο επιβεβαιωμένος εκθέτης από το fixture.');
    const withAmount = { ...winner, row: { ...winner.row, agreed_amount: 2500.25 } };
    const zero = { ...winner, id: 20, row: { ...winner.row, hall: 'Περίπτερο 12', agreed_amount: 0 } };
    const missing = { ...winner, id: 21, row: { ...winner.row, agreed_amount: null } };
    expect(
      confirmedRevenue([...leads.filter((lead) => lead.id !== 10), withAmount, zero, missing], 2026),
    ).toMatchObject([{ key: '12', count: 3, cents: 250025, missing: [missing] }]);
  });

  it('συνδυάζει κλειστά leads, περίπτερο και ποσό που λείπει', () => {
    const leads = derive(fixture()).leads;
    const ids = trackingRows(
      leads,
      { year: 2026, handler: ALL, status: 'closed', stage: '', query: '', hall: '12', missingAmount: true },
      0,
      7,
      21,
    ).map((row) => row.lead.id);
    expect(ids).toEqual([10]);
  });
});
