const express = require('express');
const app = express();

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});
app.get('/api/leads', (req, res) => {
  const leads = [
    { id: 1, company: 'Demo Solar', year: 2027, stage: 'Νέο ενδιαφέρον' },
    { id: 2, company: 'Demo Recycling', year: 2027, stage: 'Έγινε προσφορά' },
  ];

  res.json(leads);
});

app.listen(3000, '127.0.0.1', () => {
  console.log('Backend running at http://127.0.0.1:3000');
});