import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const maxBytes = 12 * 1024 * 1024;
const encoder = new TextEncoder();

async function matchesToken(expected: string, supplied: string) {
  const hashes = await Promise.all([expected, supplied].map((value) => crypto.subtle.digest('SHA-256', encoder.encode(value))));
  const first = new Uint8Array(hashes[0]);
  const second = new Uint8Array(hashes[1]);
  let difference = 0;
  for (let i = 0; i < first.length; i++) difference |= first[i] ^ second[i];
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const secret = Deno.env.get('FLOOR_PLAN_SYNC_KEY');
  const key = request.headers.get('X-Floor-Plan-Sync-Key') ?? '';
  if (!secret || secret.length < 40) return new Response('Sync is not configured.', { status: 503 });
  if (!key || key.length > 256 || !(await matchesToken(secret, key))) {
    return new Response('Unauthorized.', { status: 401 });
  }
  if (request.headers.get('Content-Type') !== 'application/pdf') {
    return new Response('Expected a PDF.', { status: 415 });
  }

  const reader = request.body?.getReader();
  if (!reader) return new Response('Missing PDF.', { status: 400 });
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return new Response('PDF exceeds 12 MiB.', { status: 413 });
      }
      chunks.push(value);
    }
  } catch {
    return new Response('Could not read the PDF.', { status: 400 });
  }

  const pdf = new Blob(chunks, { type: 'application/pdf' });
  const header = await pdf.slice(0, 5).text();
  const trailer = await pdf.slice(Math.max(0, pdf.size - 1024)).text();
  if (header !== '%PDF-' || !trailer.includes('%%EOF')) {
    return new Response('Incomplete or invalid PDF.', { status: 422 });
  }
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return new Response('Storage is not configured.', { status: 503 });

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { error } = await supabase.storage.from('crm-floor-plans').upload('hall-13.pdf', pdf, {
    contentType: 'application/pdf',
    cacheControl: '0',
    upsert: true,
  });
  if (error) return new Response('Storage upload failed.', { status: 502 });
  return new Response(null, { status: 204 });
});
