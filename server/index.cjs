const express = require('express');

const supabaseUrl = process.env.TEST_SUPABASE_URL?.trim();
const supabaseKey = process.env.TEST_SUPABASE_PUBLISHABLE_KEY?.trim();

if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(supabaseUrl ?? '')) {
  throw new Error('Στο server/.env όρισε το Project URL του δοκιμαστικού Supabase (TEST_SUPABASE_URL).');
}
// This is the default production project used by the CRM.
if (new URL(supabaseUrl).hostname === 'qyhkdyewdqrbreebmacn.supabase.co') {
  throw new Error('Χρησιμοποίησε το URL ενός ξεχωριστού δοκιμαστικού Supabase project.');
}
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(supabaseKey ?? '')) {
  throw new Error('Στο server/.env όρισε το publishable key του δοκιμαστικού project (TEST_SUPABASE_PUBLISHABLE_KEY).');
}

const leadsUrl = new URL('/rest/v1/express_test_leads', supabaseUrl);
leadsUrl.search = new URLSearchParams({ select: 'id,company,year,stage', order: 'id.asc' });

const app = express();

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});
app.get('/api/leads', async (req, res) => {
  try {
    const response = await fetch(leadsUrl, {
      headers: { apikey: supabaseKey, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.error(`Supabase Data API: HTTP ${response.status}`);
      return res.status(502).json({ error: 'Το δοκιμαστικό Supabase δεν επέστρεψε τα leads.' });
    }

    res.json(await response.json());
  } catch {
    console.error('Απέτυχε η επικοινωνία με το δοκιμαστικό Supabase.');
    res.status(502).json({ error: 'Απέτυχε η επικοινωνία με το δοκιμαστικό Supabase.' });
  }
});

app.listen(3000, '127.0.0.1', () => {
  console.log('Backend running at http://127.0.0.1:3000');
});
