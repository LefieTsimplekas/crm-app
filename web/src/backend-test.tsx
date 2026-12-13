import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

type Lead = {
  id: number;
  company: string;
  year: number;
  stage: string;
};

function BackendTest() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}api/leads`)
      .then((response) => {
        if (response.status === 502) {
          throw new Error(
            'Έλεγξε το Project URL, το publishable key και τον πίνακα express_test_leads στο δοκιμαστικό Supabase.',
          );
        }
        if (!response.ok) throw new Error('Έλεγξε αν τρέχει ο Express στη θύρα 3000.');
        return response.json();
      })
      .then((data: Lead[]) => setLeads(data))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Η φόρτωση των leads απέτυχε.'));
  }, []);

  return (
    <main>
      <h1>Leads από τον Express</h1>
      {error && <p role="alert">{error}</p>}
      {!error && leads === null && <p>Φόρτωση…</p>}
      {leads?.length === 0 && <p>Δεν υπάρχουν δοκιμαστικά leads.</p>}
      <ul>
        {leads?.map((lead) => (
          <li key={lead.id}>
            {lead.company} · {lead.year} · {lead.stage}
          </li>
        ))}
      </ul>
    </main>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<BackendTest />);
