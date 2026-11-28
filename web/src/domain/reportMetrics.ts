import type { buildReport } from './report';
import { handlerParts, norm } from './text';

export const yearCards = {
  leads: 'Leads',
  open: 'Ανοιχτά',
  exhibitors: 'Εκθέτες',
  sponsors: 'Χορηγοί',
  cancellations: 'Ακυρώσεις',
  sqm: 'Τ.μ. εκθετών',
  conversion: 'Μετατροπή',
};

export const activityCards = {
  actions: 'Ενέργειες',
  contacted: 'Εταιρείες με επαφή',
  newLeads: 'Νέα leads',
  overdue: 'Ανοιχτά χωρίς πρόσφατη επαφή',
  noContact: 'Ανοιχτά χωρίς καμία επαφή',
};

export const reportTables = {
  handlers: 'Δραστηριότητα ανά χειριστή',
  pipeline: 'Pipeline ανά στάδιο',
  followUp: 'Leads που θέλουν επικοινωνία',
  newLeadTable: 'Νέα leads περιόδου',
  actionTable: 'Ενέργειες περιόδου',
};

export type ReportMetric = {
  id: string;
  label: string;
  source: 'leads' | 'actions';
  calculation: 'count' | 'companies' | 'sqm';
  grouping: 'total' | 'handler';
  hall: string;
  stage: string;
  type: string;
  exhibitorsOnly: boolean;
};

export type ReportPreferences = { hidden: string[]; metrics: ReportMetric[] };
export const defaultReportPreferences: ReportPreferences = { hidden: [], metrics: [] };

type ReportData = ReturnType<typeof buildReport>;

export function measureReport(metric: ReportMetric, report: ReportData, handler: string) {
  const matches = (value: string | null, filter: string) => !filter || norm(value) === norm(filter);
  const records =
    metric.source === 'leads'
      ? report.yearLeads.filter(
          (lead) =>
            matches(lead.row.hall, metric.hall) &&
            matches(lead.stage, metric.stage) &&
            (!metric.exhibitorsOnly || lead.won),
        )
      : report.actions.filter((action) => matches(action.type, metric.type));

  function calculate(items: (typeof records)[number][]) {
    if (metric.calculation === 'companies') return new Set(items.map((item) => item.code)).size;
    if (metric.calculation === 'sqm') {
      return items.reduce((total, item) => total + ('row' in item ? Number(item.row.sqm) || 0 : 0), 0);
    }
    return items.length;
  }

  const groups = new Map<string, { label: string; records: (typeof records)[number][] }>();
  if (metric.grouping === 'handler') {
    for (const record of records) {
      const names = handlerParts(record.handler);
      const applicable = handler ? names.filter((name) => norm(name) === norm(handler)) : names;
      for (const name of new Map(
        (applicable.length ? applicable : ['Χωρίς χειριστή']).map((name) => [norm(name), name]),
      ).values()) {
        const key = norm(name);
        const group = groups.get(key) ?? { label: name, records: [] };
        group.records.push(record);
        groups.set(key, group);
      }
    }
  }
  return {
    total: calculate(records),
    groups: [...groups.values()]
      .map(({ label, records }) => ({ label, value: calculate(records) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'el')),
  };
}
