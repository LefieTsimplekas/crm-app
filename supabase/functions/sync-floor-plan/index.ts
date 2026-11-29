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
  if (request.method !== 'POST' && request.method !== 'GET') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
  }
  const secret = Deno.env.get('FLOOR_PLAN_SYNC_KEY');
  const key = request.headers.get('X-Floor-Plan-Sync-Key') ?? '';
  if (!secret || secret.length < 40) return new Response('Sync is not configured.', { status: 503 });
  if (!key || key.length > 256 || !(await matchesToken(secret, key))) {
    return new Response('Unauthorized.', { status: 401 });
  }
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return new Response('Storage is not configured.', { status: 503 });

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  if (request.method === 'GET') {
    const { data, error } = await supabase.from('floor_plan_files').select('id, file_name, synced_at').is('archived_at', null).order('id');
    if (error) return new Response('Could not read the floor plan catalog.', { status: 502 });
    return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
  }

  const id = request.headers.get('X-Floor-Plan-Id');
  if (id) {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
      return new Response('Invalid floor plan ID.', { status: 400 });
    }
    const { data, error } = await supabase.from('floor_plan_files').select('id').eq('id', id).is('archived_at', null).maybeSingle();
    if (error) return new Response('Could not verify the floor plan.', { status: 502 });
    if (!data) return new Response('Unregistered floor plan.', { status: 404 });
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
  const object = id ? 'catalog/' + id + '.pdf' : 'hall-13.pdf';
  const { error } = await supabase.storage.from('crm-floor-plans').upload(object, pdf, {
    contentType: 'application/pdf',
    cacheControl: '0',
    upsert: true,
  });
  if (error) return new Response('Storage upload failed.', { status: 502 });
  if (id) {
    const { error: updateError } = await supabase.from('floor_plan_files').update({ synced_at: new Date().toISOString() }).eq('id', id);
    if (updateError) return new Response('Upload status update failed.', { status: 502 });
  }
  return new Response(null, { status: 204 });
});
