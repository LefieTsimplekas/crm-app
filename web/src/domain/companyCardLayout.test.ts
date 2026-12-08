import { describe, expect, it } from 'vitest';
import { companyCardChoices, normalizeCompanyCardLayout } from './companyCardLayout';
import { companyWebsite } from './companyWebsite';

describe('Καρτέλα εταιρείας', () => {
  it('διατηρεί τη σειρά και τις κρυφές επιλογές και αγνοεί παλιές ή διπλές επιλογές', () => {
    expect(
      normalizeCompanyCardLayout({
        sections: ['Leads', 'Στοιχεία', 'Leads', 'Καταργημένη ενότητα'],
        details: [],
      }),
    ).toEqual({ ...companyCardChoices, sections: ['Leads', 'Στοιχεία'], details: [] });
  });

  it('δέχεται ιστότοπο με HTTP(S) ή απλό domain, καθώς και κενό πεδίο', () => {
    expect(companyWebsite(' example.gr/products ')).toBe('https://example.gr/products');
    expect(companyWebsite('http://www.example.gr')).toBe('http://www.example.gr/');
    expect(companyWebsite('  ')).toBeNull();
    for (const invalid of [
      'javascript:alert(1)',
      'ftp://example.gr',
      '//example.gr',
      'https://name@example.gr',
      'foo',
      'https://example.gr/a b',
    ]) {
      expect(companyWebsite(invalid)).toBeUndefined();
    }
  });
});
