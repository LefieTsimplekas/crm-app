import { describe, expect, it } from 'vitest';
import { followUpToday } from './followUps';

describe('ημερομηνία υπενθύμισης στην Ελλάδα', () => {
  it.each([
    ['2027-01-28T21:59:59Z', '2027-01-28'],
    ['2027-01-28T22:00:00Z', '2027-01-29'],
    ['2027-07-28T20:59:59Z', '2027-07-28'],
    ['2027-07-28T21:00:00Z', '2027-07-29'],
  ])('χρησιμοποιεί την τοπική ημερομηνία για %s', (instant, expected) => {
    expect(followUpToday(new Date(instant))).toBe(expected);
  });
});
