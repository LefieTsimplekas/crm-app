import { dayFromISO, todayDay } from './text';
import type { Lead } from './types';

export type StandBooking = {
  id: number;
  lead_id: number;
  year: number;
  hall: string;
  hall_key: string;
  stand: string;
  stand_key: string;
  status: 'held' | 'confirmed' | 'released';
  expires_on: string | null;
  version: number;
};

export const hallKey = (hall: string) =>
  hall
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/^(hall|περίπτερο|περιπτερο)/, '');
export const standNames = (value: string | null) =>
  (value ?? '')
    .split(/[/,;+]/)
    .map((part) => part.trim())
    .filter(Boolean);
export const standKey = (stand: string) => stand.toLowerCase().replace(/\s+/g, '');

export function bookingLabel(booking: StandBooking, today = todayDay()) {
  if (booking.status === 'confirmed') return 'Επιβεβαιωμένο';
  if (booking.status === 'released') return 'Αποδεσμευμένο';
  return dayFromISO(booking.expires_on) < today ? 'Κράτηση που έληξε' : 'Σε κράτηση';
}

export const confirmedExhibitors = (leads: Lead[], year: number) =>
  leads.filter((lead) => lead.year === year && lead.won);

export function confirmedRevenue(leads: Lead[], year: number) {
  const halls = new Map<string, { key: string; hall: string; cents: number; count: number; missing: Lead[] }>();
  for (const lead of confirmedExhibitors(leads, year)) {
    const hall = lead.row.hall?.trim() || 'Χωρίς περίπτερο';
    const key = hallKey(hall);
    const group = halls.get(key) ?? { key, hall, cents: 0, count: 0, missing: [] };
    const value = lead.row.agreed_amount;
    group.count++;
    if (value == null) group.missing.push(lead);
    else group.cents += Math.round(value * 100);
    halls.set(key, group);
  }
  return [...halls.values()].sort((a, b) => a.hall.localeCompare(b.hall, 'el', { numeric: true }));
}
