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
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}api/leads`)
      .then((response) => {
        if (!response.ok) throw new Error('Η φόρτωση απέτυχε.');
        return response.json();
      })
      .then((data: Lead[]) => setLeads(data))
      .catch(() => setError(true));
  }, []);

  return (
    <main>
      <h1>Leads από τον Express</h1>
      {error && <p>Η φόρτωση απέτυχε. Έλεγξε αν τρέχει ο Express.</p>}
      {!error && leads === null && <p>Φόρτωση…</p>}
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
