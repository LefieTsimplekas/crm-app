import { listValues } from './derive';
import type { buildReport } from './report';
import { emailsOf, handlerParts, norm } from './text';
import type { Dataset } from './types';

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
  originStage: 'Προέλευση × Πορεία ενδιαφέροντος',
  originCompanies: 'Εταιρείες και email ανά προέλευση',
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

export type MatrixColumns = { order: string[]; hidden: string[] };
export const defaultMatrixColumns: MatrixColumns = { order: [], hidden: [] };

function reportLabels(configured: string[], recorded: (string | null)[], missing: string) {
  const labels = new Map<string, string>();
  for (const item of [...configured, ...recorded]) {
    const key = norm(item);
    if (!labels.has(key)) labels.set(key, item?.trim() || missing);
  }
  return labels;
}

export function reportOrigins(leads: ReportData['yearLeads'], lists: Dataset['lists']) {
  return reportLabels(
    listValues(lists, 'Προέλευση'),
    leads.map((lead) => lead.row.source),
    'Χωρίς προέλευση',
  );
}

export function buildOriginStageMatrix(
  leads: ReportData['yearLeads'],
  lists: Dataset['lists'],
  preferences = defaultMatrixColumns,
) {
  const sources = reportOrigins(leads, lists);
  const stages = reportLabels(
    listValues(lists, 'Πορεία ενδιαφέροντος'),
    leads.map((lead) => lead.stage),
    'Χωρίς στάδιο',
  );
  const bySource = new Map<string, Map<string, number>>();
  const totals = new Map<string, number>();
  for (const lead of leads) {
    const source = norm(lead.row.source);
    const stage = norm(lead.stage);
    const counts = bySource.get(source) ?? new Map<string, number>();
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
    bySource.set(source, counts);
    totals.set(stage, (totals.get(stage) ?? 0) + 1);
  }

  const orderedKeys = [...new Set([...preferences.order, ...stages.keys()])];
  const allColumns = orderedKeys.flatMap((key) => {
    const label = stages.get(key);
    return label === undefined ? [] : [{ key, label, total: totals.get(key) ?? 0 }];
  });
  const hidden = new Set(preferences.hidden);
  const columns = allColumns.filter((column) => !hidden.has(column.key));
  const rows = Array.from(sources, ([key, label]) => {
    const counts = bySource.get(key);
    if (!counts) return [];
    const visible = columns.map((column) => counts.get(column.key) ?? 0);
    return [{ key, label, counts: visible, total: visible.reduce((sum, count) => sum + count, 0) }];
  }).flat();
  return { columns, allColumns, rows, total: columns.reduce((sum, { total }) => sum + total, 0) };
}

export function companiesByReportOrigin(
  leads: ReportData['yearLeads'],
  origins: ReadonlyMap<string, string>,
  selected: string[],
) {
  const selectedOrigins = new Set(selected);
  const companies = new Map<number, { code: number; name: string; sources: Set<string>; emails: string[] }>();
  for (const lead of leads) {
    const source = norm(lead.row.source);
    if (!selectedOrigins.has(source) || !lead.company) continue;
    const existing = companies.get(lead.code);
    if (existing) {
      existing.sources.add(source);
      continue;
    }
    const emails = new Map<string, string>();
    for (const contact of lead.company.contacts) {
      for (const email of emailsOf(contact.email)) {
        if (!emails.has(norm(email))) emails.set(norm(email), email);
      }
    }
    companies.set(lead.code, {
      code: lead.code,
      name: lead.companyName,
      sources: new Set([source]),
      emails: [...emails.values()],
    });
  }
  return [...companies.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'el'))
    .map(({ code, name, sources, emails }) => ({
      code,
      name,
      origins: [...origins].filter(([key]) => sources.has(key)).map(([, label]) => label),
      emails,
    }));
}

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
