import { describe, expect, it } from 'vitest';
import { companyNameWords, companySimilarity } from './companyNames';
import { guessImportMapping, readImportFile, sheetColumns } from './excelImport';
import { calculateOffer, offerSpaceLabels } from './offer';

describe('εισαγωγή εταιρειών', () => {
  it('διατηρεί εισαγωγικά, κενές γραμμές και μικτούς τίτλους στο CSV', async () => {
    const file = new File(
      ['\nΕταιρεία;Country;Τ.μ.;Σημειώσεις\n\n"Alpha; Energy";Greece;12,5;"A ""quote"""\n'],
      'leads.csv',
    );
    const [sheet] = await readImportFile(file);
    const { headers, rows } = sheetColumns(sheet);

    expect(guessImportMapping(headers)).toEqual({ company: '0', country: '1', sqm: '2', notes: '3' });
    expect(rows).toEqual([{ line: 4, cells: ['Alpha; Energy', 'Greece', '12,5', 'A "quote"'] }]);
  });

  it('αναγνωρίζει παρόμοιες λατινικές και ελληνικές επωνυμίες', () => {
    const name = companyNameWords('ΑΛΦΑ ΕΝΕΡΓΕΙΑ Α.Ε.');
    expect(companySimilarity(name, companyNameWords('Alfa Energeia Ltd'))).toBe(1);
    expect(companySimilarity(name, companyNameWords('Solar Corp'))).toBeLessThan(0.8);
  });
});

describe('οικονομικές προσφορές', () => {
  it('εμφανίζει χωριστά τα τ.μ. ανά αριθμό όψεων χωρίς να διπλομετρά την κατασκευή', () => {
    expect(offerSpaceLabels({ quantities: { s1: 16, s3: '24.5', outdoor: 9, booth: 40.5 } })).toEqual([
      '16 τ.μ. · 1 όψ.',
      '24,5 τ.μ. · 3 όψ.',
      '9 τ.μ. υπαίθρ.',
    ]);
  });

  it('χρησιμοποιεί μόνο τα επιδοτούμενα τ.μ. όταν η προσφορά είναι επιδοτούμενη', () => {
    expect(offerSpaceLabels({ quantities: { s2: 27 }, subsidizedSqm: '24.5' })).toEqual(['24,5 τ.μ.']);
    expect(offerSpaceLabels({ quantities: { stage: 1, booth: 27 } })).toEqual([]);
  });

  it('χρεώνει 16 τ.μ. με 66 € και τα υπόλοιπα με 91 € χωρίς εκπτώσεις στην επιδοτούμενη προσφορά', () => {
    const offer = calculateOffer({
      prices: { s1: 130, outdoor: 60, booth: 35, stage: 500 },
      quantities: { s1: 100, outdoor: 40, booth: 50, stage: 1 },
      subsidizedSqm: 50,
      discount: 10,
      extraDiscount: 5,
      registration: 110,
      vat: 24,
    });
    expect(offer.subsidy).toEqual({
      initial: { sqm: 16, price: 66, total: 1056 },
      additional: { sqm: 34, price: 91, total: 3094 },
    });
    expect(offer.discount).toBe(0);
    expect(offer.extraDiscount).toBe(0);
    expect(offer.total).toBe(6010);
    expect(offer.final).toBeCloseTo(7452.4);
  });

  it.each([
    [12, 792],
    [16, 1056],
    [16.5, 1101.5],
  ])('υπολογίζει τη χρέωση στην επιδοτούμενη κλίμακα για %s τ.μ.', (subsidizedSqm, space) => {
    const offer = calculateOffer({
      prices: {},
      quantities: {},
      subsidizedSqm,
      extraDiscount: 20,
      registration: 110,
      vat: 0,
    });
    expect(offer.space).toBe(space);
    expect(offer.total).toBe(space + 110);
  });

  it('αθροίζει τις στεγασμένες γραμμές και υπολογίζει χωριστή έκπτωση για τον υπαίθριο χώρο', () => {
    const offer = calculateOffer({
      prices: { s1: 130, s2: 140, outdoor: 60, booth: 35 },
      quantities: { s1: 60, s2: 10, outdoor: 40, booth: 70 },
      extraDiscount: 0,
      registration: 110,
      vat: 24,
    });

    expect(offer.spaceDiscounts).toEqual({ indoor: { rate: 15, value: 1380 }, outdoor: { rate: 10, value: 240 } });
    expect(offer.total).toBe(12540);
  });

  it.each([
    [39.5, 0],
    [40, 10],
    [63.5, 10],
    [64, 15],
    [99.5, 15],
    [100, 20],
  ])('εφαρμόζει στα %s τ.μ. έκπτωση %s%%', (sqm, rate) => {
    const offer = calculateOffer({
      prices: { s1: 130, outdoor: 60 },
      quantities: { s1: sqm, outdoor: sqm },
      extraDiscount: 0,
      registration: 110,
      vat: 24,
    });

    expect(offer.spaceDiscounts.indoor.rate).toBe(rate);
    expect(offer.spaceDiscounts.outdoor.rate).toBe(rate);
  });

  it('εφαρμόζει τις διαδοχικές εκπτώσεις στον χώρο και ΦΠΑ στο καθαρό σύνολο', () => {
    const offer = calculateOffer({
      prices: { s1: 140, booth: 35 },
      quantities: { s1: 16, booth: 16 },
      discount: 10,
      extraDiscount: 5,
      registration: 110,
      vat: 24,
    });
    expect(offer.space).toBe(2240);
    expect(offer.total).toBeCloseTo(2585.2);
    expect(offer.final).toBeCloseTo(3205.648);
  });

  it('διατηρεί το όριο των 100 ευρώ του αρχικού προτύπου', () => {
    const offer = calculateOffer({
      prices: {},
      quantities: {},
      discount: 0,
      extraDiscount: 0,
      registration: 100,
      vat: 24,
    });
    expect(offer.final).toBe(0);
  });
});
