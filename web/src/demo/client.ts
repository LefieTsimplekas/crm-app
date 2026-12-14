import { createClient } from '@supabase/supabase-js';
import { hallKey, standKey } from '../domain/stands';
import { createDemoData } from './data';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
const dataset = createDemoData();
const tables: Tables = {
  companies: dataset.companies.map((row) => ({ ...row })),
  leads: dataset.leads.map((row) => ({ ...row })),
  contacts: dataset.contacts.map((row) => ({ ...row })),
  actions: dataset.actions.map((row) => ({ ...row })),
  lists: Object.entries(dataset.lists).flatMap(([list_name, values]) =>
    values.map((value, position) => ({ list_name, position, value })),
  ),
  user_prefs: [],
  stand_bookings: [],
  offer_versions: [],
  follow_up_reminders: [],
};
const database = 'https://crm-demo.invalid';
const createdAt = () => new Date().toISOString();
const fail = (message = 'Η λειτουργία δεν είναι διαθέσιμη στο demo.', code = 'DEMO_ONLY') =>
  Response.json({ message, code }, { status: code === '23505' ? 409 : 400 });

function insert(table: string, values: Row) {
  const rows = tables[table];
  const primary = table === 'companies' ? 'code' : 'id';
  const row = {
    [primary]: Math.max(0, ...rows.map((item) => Number(item[primary]) || 0)) + 1,
    created_at: createdAt(),
    ...values,
  };
  rows.push(row);
  return row;
}

function deleteCompany(code: unknown) {
  const removedLeads = new Set(tables.leads.filter((row) => row.company_code === code).map((row) => row.id));
  tables.offer_versions = tables.offer_versions.filter((row) => !removedLeads.has(row.lead_id));
  tables.follow_up_reminders = tables.follow_up_reminders.filter((row) => !removedLeads.has(row.lead_id));
  for (const table of ['leads', 'contacts', 'actions']) {
    tables[table] = tables[table].filter((row) => row.company_code !== code);
  }
}

const listFields: Record<string, [string, string]> = {
  'Πορεία ενδιαφέροντος': ['leads', 'stage'],
  Χορηγία: ['leads', 'sponsor'],
  Προέλευση: ['leads', 'source'],
  Κλάδος: ['companies', 'sector'],
  Hall: ['leads', 'hall'],
  'FG/RET': ['companies', 'fgret'],
  Tellody: ['companies', 'tellody'],
  'Τύπος ενέργειας': ['actions', 'type'],
  'Λόγος ακύρωσης': ['leads', 'cancel_reason'],
};

function renameListOption(option: Row, name: string) {
  const field = listFields[String(option.list_name)];
  if (field) {
    const [table, column] = field;
    for (const row of tables[table]) {
      if (row[column] === option.value) row[column] = name;
    }
  }
  option.value = name;
}

function runProcedure(name: string, args: Row) {
  const lead = () => tables.leads.find((row) => row.company_code === args.p_company_code && row.year === args.p_year);
  const leadFields = args.p_lead as Row | undefined;
  switch (name) {
    case 'create_lead_bundle': {
      if (!leadFields) return fail();
      let company = tables.companies.find((row) => row.code === args.p_company_code);
      if (company && tables.leads.some((row) => row.company_code === company?.code && row.year === leadFields.year)) {
        return fail('Υπάρχει ήδη lead για αυτή τη χρονιά.', '23505');
      }
      if (!company) company = insert('companies', args.p_company as Row);
      const savedLead = insert('leads', { ...leadFields, company_code: company.code });
      const contact = args.p_contact
        ? insert('contacts', { ...(args.p_contact as Row), company_code: company.code, is_primary: true })
        : null;
      const action = args.p_action
        ? insert('actions', {
            ...(args.p_action as Row),
            company_code: company.code,
            lead_year: savedLead.year,
            handler: savedLead.handler,
            action_date: (args.p_action as Row).action_date || createdAt().slice(0, 10),
          })
        : null;
      return Response.json({ company, lead: savedLead, contact, action });
    }
    case 'save_action_with_lead': {
      const savedLead = lead();
      if (!savedLead) return fail('Δεν βρέθηκε το lead.');
      Object.assign(savedLead, args.p_updates);
      const action = args.p_action
        ? insert('actions', { ...(args.p_action as Row), company_code: savedLead.company_code })
        : null;
      return Response.json({ lead: savedLead, action });
    }
    case 'save_action_with_follow_up': {
      const savedLead = lead();
      if (!savedLead) return fail('Δεν βρέθηκε το lead.');
      if (tables.follow_up_reminders.some((row) => row.id === args.p_reminder_id))
        return Response.json({ lead: savedLead, action: null });
      const action = insert('actions', { ...(args.p_action as Row), company_code: savedLead.company_code });
      insert('follow_up_reminders', {
        id: args.p_reminder_id,
        lead_id: savedLead.id,
        due_on: args.p_due_on,
        note: args.p_note,
        completed_at: null,
      });
      Object.assign(savedLead, args.p_updates);
      return Response.json({ lead: savedLead, action });
    }
    case 'delete_company_lead': {
      const target = tables.leads.find((row) => row.id === args.p_lead_id && row.company_code === args.p_company_code);
      if (!target) return Response.json(false);
      tables.leads = tables.leads.filter((row) => row !== target);
      tables.offer_versions = tables.offer_versions.filter((row) => row.lead_id !== target.id);
      tables.follow_up_reminders = tables.follow_up_reminders.filter((row) => row.lead_id !== target.id);
      tables.actions = tables.actions.filter(
        (row) => row.company_code !== target.company_code || row.lead_year !== target.year,
      );
      return Response.json(true);
    }
    case 'save_sole_primary_contact': {
      const contacts = tables.contacts.filter((row) => row.company_code === args.p_company_code);
      const target = contacts.find((row) => row.id === args.p_contact_id);
      if (args.p_contact_id && !target) return Response.json(false);
      contacts.forEach((row) => {
        row.is_primary = row === target;
      });
      if (target) Object.assign(target, args.p_fields, { is_primary: true });
      else insert('contacts', { ...(args.p_fields as Row), company_code: args.p_company_code, is_primary: true });
      return Response.json(true);
    }
    case 'edit_list_option': {
      const options = tables.lists
        .filter((row) => row.list_name === args.p_list)
        .sort((a, b) => Number(a.position) - Number(b.position));
      const index = options.findIndex((row) => row.position === args.p_position && row.value === args.p_expected);
      const option = options[index];
      if (!option) return Response.json(false);
      if (args.p_operation === 'remove') tables.lists = tables.lists.filter((row) => row !== option);
      else if (args.p_operation === 'rename' && typeof args.p_argument === 'string') {
        renameListOption(option, args.p_argument);
      } else if (args.p_operation === 'up' || args.p_operation === 'down') {
        const swap = options[index + (args.p_operation === 'up' ? -1 : 1)];
        if (!swap) return Response.json(false);
        [option.position, swap.position] = [swap.position, option.position];
      }
      return Response.json(true);
    }
    default:
      return fail();
  }
}

function matches(row: Row, params: URLSearchParams) {
  return [...params].every(([key, value]) => {
    if (value === 'is.null') return row[key] == null;
    if (!Object.hasOwn(row, key)) return !/^(eq|in|gte|lte)\./.test(value);
    if (value.startsWith('neq.')) return String(row[key]) !== value.slice(4);
    if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
    return true;
  });
}

function demoBooking(row: Row, fields: Row) {
  const values = { ...row, ...fields };
  return {
    ...values,
    hall_key: hallKey(String(values.hall ?? '')),
    stand_key: standKey(String(values.stand ?? '')),
    version: Number(values.version ?? 0) + 1,
  };
}

function demoBookingDuplicates(row: Row) {
  return (
    row.status !== 'released' &&
    tables.stand_bookings.some(
      (other) =>
        other.status !== 'released' &&
        other.id !== row.id &&
        other.year === row.year &&
        other.hall_key === row.hall_key &&
        other.stand_key === row.stand_key,
    )
  );
}

// The SDK builds the same queries as the live UI. This transport never uses the network.
const localFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.origin !== database || !url.pathname.startsWith('/rest/v1/')) return fail();
  const table = decodeURIComponent(url.pathname.slice('/rest/v1/'.length));
  const method = request.method;
  if (table.startsWith('rpc/')) return runProcedure(table.slice(4), (await request.json()) as Row);
  if (!Object.hasOwn(tables, table)) return fail();

  const params = url.searchParams;
  let rows = tables[table].filter((row) => matches(row, params));
  if (method === 'POST') {
    const payload = (await request.json()) as Row | Row[];
    const values = Array.isArray(payload) ? payload : [payload];
    if (table === 'user_prefs') tables.user_prefs = [];
    if (
      table === 'leads' &&
      values.some((item) =>
        tables.leads.some((row) => row.company_code === item.company_code && row.year === item.year),
      )
    ) {
      return fail('Υπάρχει ήδη lead για αυτή τη χρονιά.', '23505');
    }
    const inserts = table === 'stand_bookings' ? values.map((item) => demoBooking({}, item)) : values;
    if (table === 'stand_bookings' && inserts.some(demoBookingDuplicates))
      return fail('Το stand είναι δεσμευμένο.', '23505');
    rows = inserts
      .filter(
        (item) =>
          !['offer_versions', 'follow_up_reminders'].includes(table) ||
          !tables[table].some((row) => row.id === item.id),
      )
      .map((item) => insert(table, item));
  } else if (method === 'PATCH') {
    const changes = (await request.json()) as Row;
    if (table === 'stand_bookings') {
      const updated = rows.map((row) => demoBooking(row, changes));
      if (updated.some(demoBookingDuplicates)) return fail('Το stand είναι δεσμευμένο.', '23505');
      rows.forEach((row, index) => Object.assign(row, updated[index]));
    } else rows.forEach((row) => Object.assign(row, changes));
  } else if (method === 'DELETE') {
    if (table === 'companies') rows.forEach((row) => deleteCompany(row.code));
    if (table === 'leads') {
      const removedLeads = new Set(rows.map((row) => row.id));
      tables.offer_versions = tables.offer_versions.filter((row) => !removedLeads.has(row.lead_id));
      tables.follow_up_reminders = tables.follow_up_reminders.filter((row) => !removedLeads.has(row.lead_id));
    }
    tables[table] = tables[table].filter((row) => !rows.includes(row));
  }
  if (table === 'offer_versions' && method === 'GET') {
    rows.sort(
      (a, b) => String(b.created_at).localeCompare(String(a.created_at)) || String(b.id).localeCompare(String(a.id)),
    );
  }
  if (table === 'follow_up_reminders' && method === 'GET') {
    rows.sort((a, b) => String(a.due_on).localeCompare(String(b.due_on)) || String(a.id).localeCompare(String(b.id)));
  }
  const offset = Number(params.get('offset') ?? 0);
  const limit = Number(params.get('limit') ?? rows.length);
  rows = rows.slice(offset, offset + limit);
  return Response.json(rows);
};

export const supabase = createClient(database, 'crm-demo-key', {
  global: { fetch: localFetch },
  auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
});
export function trackTrafficFor() {}
export async function flushTraffic() {}
