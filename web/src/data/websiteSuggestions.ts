import { FunctionsFetchError, FunctionsRelayError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { companyWebsite } from '../domain/companyWebsite';

const messages: Record<string, string> = {
  missing_secret: 'Λείπει η ρύθμιση Tavily ή Groq στο Supabase.',
  tavily_limit: 'Έφτασες στο όριο του Tavily. Έλεγξε τη διαθέσιμη χρήση στον λογαριασμό Tavily.',
  groq_limit: 'Το Groq έφτασε προσωρινά στο όριο χρήσης. Δοκίμασε αργότερα.',
  read_only: 'Η εύρεση ιστοτόπου είναι διαθέσιμη σε χρήστες με δικαίωμα επεξεργασίας.',
  not_authenticated: 'Συνδέσου ξανά στο CRM για να κάνεις αναζήτηση.',
  timeout: 'Η αναζήτηση καθυστέρησε. Δοκίμασε ξανά.',
  access_unavailable: 'Το Supabase δεν μπόρεσε να ελέγξει τα δικαιώματα επεξεργασίας στο CRM.',
  tavily_error: 'Το Tavily δεν ολοκλήρωσε την αναζήτηση. Δοκίμασε ξανά.',
  groq_invalid_key: 'Το Groq απέρριψε το κλειδί. Έλεγξε το GROQ_API_KEY στα Secrets του Supabase.',
  groq_access: 'Το Groq δεν επιτρέπει στο project να χρησιμοποιήσει το μοντέλο για την εύρεση ιστοτόπου.',
  groq_error: 'Το Groq δεν μπόρεσε να αξιολογήσει τα αποτελέσματα της αναζήτησης.',
};
export const lookupFailed = 'Η αναζήτηση ιστοτόπου δεν ολοκληρώθηκε.';

export async function suggestWebsite(name: string, country: string) {
  const { data, error } = await supabase.functions.invoke<{ website: string | null }>('suggest-website', {
    body: { name, country },
  });
  if (error) {
    if (error instanceof FunctionsFetchError) {
      throw new Error('Το CRM δεν μπόρεσε να συνδεθεί με τη συνάρτηση εύρεσης ιστοτόπου στο Supabase.');
    }
    const response = error.context;
    if (response instanceof Response) {
      if (response.status === 404) {
        throw new Error('Η συνάρτηση suggest-website δεν βρέθηκε στο Supabase του CRM.');
      }
      const body = await response.json().catch(() => null);
      const code = typeof body?.error === 'string' ? body.error : '';
      if (Object.hasOwn(messages, code)) throw new Error(messages[code]);
      if (response.status === 401) throw new Error(messages.not_authenticated);
      throw new Error(`${lookupFailed} (Supabase HTTP ${response.status})`);
    }
    if (error instanceof FunctionsRelayError) {
      throw new Error('Το Supabase δεν μπόρεσε να εκτελέσει τη συνάρτηση εύρεσης ιστοτόπου.');
    }
    throw new Error(lookupFailed);
  }
  return typeof data?.website === 'string' && /^https?:\/\//i.test(data.website)
    ? (companyWebsite(data.website) ?? null)
    : null;
}
