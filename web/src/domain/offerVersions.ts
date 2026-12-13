import type { OfferLanguage, OfferNumbers } from './offer';

export type OfferPreferences = Pick<OfferNumbers, 'prices' | 'registration' | 'vat'> & {
  language: OfferLanguage;
  valid: number | string;
  payment: Partial<Record<OfferLanguage, string>>;
};

export type OfferSnapshot = Pick<OfferNumbers, 'quantities' | 'discount' | 'subsidizedSqm' | 'extraDiscount'> & {
  company: string;
  hall: string;
  stand: string;
  prefs: OfferPreferences;
};

export type OfferVersion = {
  id: string;
  created_at: string;
  amount: number;
  snapshot: OfferSnapshot;
};
