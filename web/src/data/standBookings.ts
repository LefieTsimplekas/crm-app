import { useEffect, useState } from 'react';
import type { StandBooking } from '../domain/stands';
import { supabase } from './supabase';

type BookingScope = { year?: number; leadId?: number; revision?: number };
type BookingState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: StandBooking[] };

export function useStandBookings({ year, leadId, revision: externalRevision = 0 }: BookingScope) {
  const [revision, setRevision] = useState(0);
  const scope = `${year}/${leadId ?? ''}/${revision}/${externalRevision}`;
  const [result, setResult] = useState<{ scope: string; state: BookingState }>();

  useEffect(() => {
    if (year === undefined) return;
    const bookingYear = year;
    let active = true;
    async function load() {
      try {
        const rows: StandBooking[] = [];
        for (let offset = 0; ; offset += 500) {
          const query = supabase.from('stand_bookings').select('*').eq('year', bookingYear).neq('status', 'released');
          const { data, error } = await (leadId === undefined ? query : query.eq('lead_id', leadId))
            .order('id')
            .range(offset, offset + 499);
          if (error) throw error;
          rows.push(...(data as StandBooking[]));
          if (data.length < 500) break;
        }
        if (active) setResult({ scope, state: { status: 'ready', rows } });
      } catch {
        if (active) setResult({ scope, state: { status: 'error' } });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [scope, year, leadId]);

  return {
    state: result?.scope === scope ? result.state : ({ status: 'loading' } as const),
    refresh: () => setRevision((value) => value + 1),
  };
}
