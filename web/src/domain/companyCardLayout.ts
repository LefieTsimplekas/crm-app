export const companyCardChoices = {
  sections: ['Στοιχεία', 'Επαφές', 'Leads', 'Ιστορικό ενεργειών'],
  details: ['Κλάδος', 'Χώρα', 'FG/RET', 'Tellody', 'Ιστότοπος', 'Σύνδεσμος αρχείων'],
  leads: [
    'Χειριστής',
    'Χορηγία',
    'Προέλευση',
    'Hall / Stand',
    'Τ.μ.',
    'Συμφωνημένο ποσό (χωρίς ΦΠΑ)',
    'Τελευταία επαφή',
    'Εκθέτης προηγ. χρονιάς',
    'Λόγος ακύρωσης',
    'Σημειώσεις',
    'Αρχικά σχόλια List',
  ],
  contacts: ['Θέση', 'Τηλέφωνο', 'Email', 'Σημειώσεις'],
};

export type CompanyCardLayout = typeof companyCardChoices;

export function normalizeCompanyCardLayout(value?: Partial<CompanyCardLayout>): CompanyCardLayout {
  const valid = (key: keyof CompanyCardLayout) =>
    Array.isArray(value?.[key])
      ? [...new Set(value[key].filter((label) => companyCardChoices[key].includes(label)))]
      : companyCardChoices[key];
  return { sections: valid('sections'), details: valid('details'), leads: valid('leads'), contacts: valid('contacts') };
}
