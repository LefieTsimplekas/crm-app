export type FollowUp = {
  id: string;
  lead_id: number;
  due_on: string;
  note: string;
};

const athensCalendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Athens',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const followUpToday = (now = new Date()) => athensCalendar.format(now);
