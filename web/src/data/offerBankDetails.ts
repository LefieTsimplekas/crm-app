function storageKey(userId: string) {
  return `leadscrm:offer-bank-details:${userId}`;
}

export function loadOfferBankDetails(userId: string) {
  try {
    return localStorage.getItem(storageKey(userId)) ?? '';
  } catch {
    return '';
  }
}

export function saveOfferBankDetails(userId: string, details: string) {
  if (details) localStorage.setItem(storageKey(userId), details);
  else localStorage.removeItem(storageKey(userId));
}
