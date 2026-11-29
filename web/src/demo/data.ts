import type { Dataset } from '../domain/types';

export const demoUser = { id: 'crm-demo-visitor', email: 'demo@crm.example' };
const year = new Date().getFullYear();
const stages = [
  'Προς επικοινωνία',
  'Αρχικό ενημερωτικό email',
  'Ζεστό ενδιαφέρον',
  'Αναμονή πρότασης',
  'Οικονομική πρόταση',
  'Εξέλιξη σε εκθέτη',
  'Ακύρωση ενδιαφέροντος',
];
const handlers = ['Χειριστής Α', 'Χειριστής Β'];
const origins = ['Νέο Lead · Φόρμα', 'Παλιός Εκθέτης · Προσέγγιση', 'Νέο Lead · Εισερχόμενο'];
const sectors = ['Αποθήκευση ενέργειας', 'Ανακύκλωση', 'Ενεργειακή αποδοτικότητα', 'Φωτοβολταϊκά'];
const companies = [
  'Helio Demo Systems',
  'Circle Demo Materials',
  'Volt Demo Storage',
  'Thermo Demo Solutions',
  'Green Demo Grid',
  'Nova Demo Recycling',
  'Bright Demo Solar',
  'Terra Demo Energy',
];

function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

export function createDemoData(): Dataset {
  return {
    companies: companies.map((name, index) => ({
      code: index + 1,
      name,
      sector: sectors[index % sectors.length],
      country: index % 3 ? 'Ελλάδα' : 'Ιταλία',
      fgret: index % 2 ? 'FG' : 'RET',
      tellody: index % 3 ? 'GR' : 'EN',
      files_link: null,
      list_id: null,
    })),
    contacts: companies.map((_, index) => ({
      id: index + 1,
      company_code: index + 1,
      name: `Δοκιμαστική επαφή ${index + 1}`,
      role: 'Υπεύθυνος συμμετοχής',
      phone: null,
      email: `contact${index + 1}@crm.example`,
      is_primary: true,
      notes: null,
    })),
    leads: companies.flatMap((_, index) =>
      (index % 2 ? [year] : [year, year - 1]).map((edition) => ({
        id: (index + 1) * 10 + Number(edition === year),
        company_code: index + 1,
        year: edition,
        source: origins[index % origins.length],
        handler: handlers[index % handlers.length],
        stage: edition === year ? stages[[2, 0, 4, 5, 1, 6, 3, 5][index]] : stages[5],
        sponsor: index === 7 ? 'Χορηγός' : null,
        cancel_reason: index === 5 ? 'Κόστος / budget' : null,
        hall: index % 2 ? 'HALL 12' : 'HALL 13',
        stand: index > 1 ? `A0${index}` : null,
        sqm: [16, null, 24, 32, 16, null, 24, 48][index],
        notes: 'Ενδεικτική εγγραφή για την παρουσίαση του CRM.',
        list_comments: null,
        created_at: `${daysAgo(index + 1)}T08:00:00Z`,
      })),
    ),
    actions: [0, 2, 3, 4, 5, 7].map((index, position) => ({
      id: index + 1,
      company_code: index + 1,
      lead_year: year,
      action_date: daysAgo([1, 4, 6, 10, 15, 25][position]),
      type: ['Email', 'Τηλέφωνο', 'Συνάντηση'][position % 3],
      description: [
        'Στάλθηκε ενημερωτικό υλικό.',
        'Έγινε συζήτηση για τον χώρο.',
        'Καταγράφηκε ενδιαφέρον για συμμετοχή.',
      ][position % 3],
      handler: handlers[index % handlers.length],
    })),
    lists: {
      'Πορεία ενδιαφέροντος': stages,
      Χορηγία: ['Ενδιαφέρον για χορηγία', 'Πρόταση χορηγίας', 'Χορηγός', 'Δεν προχώρησε'],
      'Λόγος ακύρωσης': ['Κόστος / budget', 'Δεν ταιριάζει στο προφίλ'],
      Προέλευση: origins,
      Χειριστής: handlers,
      Χρονιά: [String(year - 1), String(year), String(year + 1)],
      'Τύπος ενέργειας': ['Τηλέφωνο', 'Email', 'Συνάντηση', 'Σχόλιο'],
      Hall: ['HALL 12', 'HALL 13', 'Χωρίς Περίπτερο'],
      'FG/RET': ['FG', 'RET'],
      Tellody: ['GR', 'EN'],
      Κλάδος: sectors,
    },
  };
}
