export const offerLines = [
  ['s1', 130, 'm²', 'Ίχνος εδάφους μιας όψης', 'Raw space, one side'],
  ['s2', 140, 'm²', 'Ίχνος εδάφους δύο όψεων', 'Raw space, two sides'],
  ['s3', 150, 'm²', 'Ίχνος εδάφους τριών όψεων', 'Raw space, three sides'],
  ['s4', 160, 'm²', 'Ίχνος εδάφους τεσσάρων όψεων', 'Raw space, four sides'],
  ['mini', 990, 'τεμ.', 'Mini booth 6 τ.μ. με τυποποιημένη κατασκευή', 'Mini booth 6 m² with preconstructed booth'],
  ['outdoor', 60, 'm²', 'Υπαίθριος χώρος', 'Outdoor space'],
  ['booth', 35, 'm²', 'Τυποποιημένη κατασκευή HELEXPO τύπου 2', 'HELEXPO standard booth, Type 2'],
  ['stage', 500, 'τεμ.', 'Μισάωρη εκδήλωση στο Open Stage', 'Half-hour event on the Open Stage'],
] as const;

export const subsidizedSpaceRates = {
  limit: 16,
  initial: 66,
  additional: 91,
} as const;

type Line = (typeof offerLines)[number][0];
export type OfferLanguage = 'el' | 'en';
type Amount = number | string;
export type OfferNumbers = {
  prices: Partial<Record<Line, Amount>>;
  quantities: Partial<Record<Line, Amount>>;
  discount?: Amount;
  subsidizedSqm?: Amount;
  extraDiscount: Amount;
  registration: Amount;
  vat: Amount;
};

export const defaultPayment = {
  el: 'Με την οριστικοποίηση της Δήλωσης Συμμετοχής θα πρέπει να κατατεθεί το 50% του συνολικού ποσού του τιμολογίου και η εξόφληση να πραγματοποιηθεί κατά το προπαρασκευαστικό στάδιο της έκθεσης, έως 01/03/2027.\n\nΣε περίπτωση εξόφλησης με επιταγές, θα πρέπει με την οριστικοποίηση της Δήλωσης Συμμετοχής να κατατεθούν δύο επιταγές για το 50% η καθεμία, με λήξεις 01/03/2027 και 09/05/2027.',
  en: 'Once the Participation Form has been finalized, full payment of the total amount is due immediately.',
};

const amount = (value: Amount | undefined) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
};

const indoorKeys = ['s1', 's2', 's3', 's4'] as const;
const squareMeters = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 3 });

export function offerSpaceLabels({ quantities, subsidizedSqm }: Pick<OfferNumbers, 'quantities' | 'subsidizedSqm'>) {
  const formatArea = (value: number) => `${squareMeters.format(value)} τ.μ.`;
  if (subsidizedSqm !== undefined) {
    const area = amount(subsidizedSqm);
    return area > 0 ? [formatArea(area)] : [];
  }

  const labels = indoorKeys.flatMap((key, index) => {
    const area = amount(quantities?.[key]);
    return area > 0 ? [`${formatArea(area)} · ${index + 1} όψ.`] : [];
  });
  const outdoor = amount(quantities?.outdoor);
  if (outdoor > 0) labels.push(`${formatArea(outdoor)} υπαίθρ.`);
  const mini = amount(quantities?.mini);
  if (mini > 0) labels.push(`${squareMeters.format(mini)} × Mini booth 6 τ.μ.`);
  return labels;
}

function spaceDiscountRate(sqm: number) {
  if (sqm >= 100) return 20;
  if (sqm >= 64) return 15;
  if (sqm >= 40) return 10;
  return 0;
}

export function calculateOffer(offer: OfferNumbers) {
  const subsidized = offer.subsidizedSqm !== undefined;
  const sqm = amount(offer.subsidizedSqm);
  const { limit, initial, additional } = subsidizedSpaceRates;
  const initialSqm = Math.min(sqm, limit);
  const additionalSqm = Math.max(0, sqm - limit);
  const subsidy = subsidized
    ? {
        initial: { sqm: initialSqm, price: initial, total: initialSqm * initial },
        additional: { sqm: additionalSqm, price: additional, total: additionalSqm * additional },
      }
    : null;
  const lines = Object.fromEntries(
    offerLines.map(([key]) => [
      key,
      subsidized && key !== 'booth' ? 0 : amount(offer.prices[key]) * amount(offer.quantities[key]),
    ]),
  ) as Record<Line, number>;
  const indoorSpace = indoorKeys.reduce((sum, key) => sum + lines[key], 0);
  const indoorSqm = indoorKeys.reduce((sum, key) => sum + amount(offer.quantities[key]), 0);
  const outdoorSqm = amount(offer.quantities.outdoor);
  const space = subsidy ? subsidy.initial.total + subsidy.additional.total : indoorSpace + lines.outdoor;
  const manualRate = offer.discount === undefined ? undefined : Math.min(100, amount(offer.discount));
  const indoorRate = subsidized ? 0 : (manualRate ?? spaceDiscountRate(indoorSqm));
  const outdoorRate = subsidized ? 0 : (manualRate ?? spaceDiscountRate(outdoorSqm));
  const spaceDiscounts = {
    indoor: { rate: indoorRate, value: (indoorSpace * indoorRate) / 100 },
    outdoor: { rate: outdoorRate, value: (lines.outdoor * outdoorRate) / 100 },
  };
  const discount = spaceDiscounts.indoor.value + spaceDiscounts.outdoor.value;
  const extraDiscount = subsidized ? 0 : ((space - discount) * Math.min(100, amount(offer.extraDiscount))) / 100;
  const net = space - discount - extraDiscount + lines.mini + lines.booth + lines.stage + amount(offer.registration);
  const total = subsidized || net > 100 ? net : 0; // ίδιος κανόνας με το πρότυπο Excel
  const vat = (total * amount(offer.vat)) / 100;
  return { lines, space, subsidy, spaceDiscounts, discount, extraDiscount, total, vat, final: total + vat };
}
