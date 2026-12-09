import { describe, expect, it } from 'vitest';
import { floorPlanForHall } from './floorPlans';

const choices = [
  { value: 'hall13', label: 'Hall 13' },
  { value: 'hall12', label: 'Κυκλική Οικονομία', fileName: 'Hall 12 - FGEnergy.pdf' },
  { value: 'hall120', label: 'Hall 120' },
];

describe('floorPlanForHall', () => {
  it('matches the lead hall against published names and file names', () => {
    expect(floorPlanForHall('Περίπτερο 13', choices)).toBe('hall13');
    expect(floorPlanForHall('12', choices)).toBe('hall12');
  });

  it('leaves the choice blank for a missing or unmatched hall', () => {
    expect(floorPlanForHall('', choices)).toBe('');
    expect(floorPlanForHall('Hall 1', choices)).toBe('');
  });

  it('leaves the choice blank when multiple plans or conflicting hall names match', () => {
    expect(floorPlanForHall('13', [...choices, { value: 'copy', label: 'Hall 13 - δεύτερη κάτοψη' }])).toBe('');
    expect(floorPlanForHall('12', [{ value: 'wrong', label: 'Hall 12', fileName: 'Hall 13.pdf' }])).toBe('');
  });
});
