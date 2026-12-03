import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const pdfType = 'application/pdf';
const workbookType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const workbookObject = 'interest-forms.xlsx';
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

  const workbook = request.headers.get('X-Team-Workbook');
  const id = request.headers.get('X-Floor-Plan-Id');
  if (workbook !== null && (workbook !== workbookObject || id !== null)) {
    return new Response('Unregistered team workbook.', { status: 400 });
  }
  const contentType = workbook ? workbookType : pdfType;
  const maxMiB = workbook ? 6 : 12;
  const maxBytes = maxMiB * 1024 * 1024;
  if (id) {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
      return new Response('Invalid floor plan ID.', { status: 400 });
    }
    const { data, error } = await supabase.from('floor_plan_files').select('id').eq('id', id).is('archived_at', null).maybeSingle();
    if (error) return new Response('Could not verify the floor plan.', { status: 502 });
    if (!data) return new Response('Unregistered floor plan.', { status: 404 });
  }

  if (request.headers.get('Content-Type') !== contentType) {
    return new Response('Unexpected file type.', { status: 415 });
  }

  const reader = request.body?.getReader();
  if (!reader) return new Response('Missing file.', { status: 400 });
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return new Response(`File exceeds ${maxMiB} MiB.`, { status: 413 });
      }
      chunks.push(value);
    }
  } catch {
    return new Response('Could not read the file.', { status: 400 });
  }

  const file = new Blob(chunks, { type: contentType });
  if (workbook) {
    // An XLSX is a ZIP archive. Require a local ZIP header and a completed archive.
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    const end = new Uint8Array(await file.slice(Math.max(0, file.size - 65557)).arrayBuffer());
    const zipHeader = head[0] === 80 && head[1] === 75 && head[2] === 3 && head[3] === 4;
    const zipEnd = end.some((byte, i) =>
      i <= end.length - 22 && byte === 80 && end[i + 1] === 75 && end[i + 2] === 5 && end[i + 3] === 6 &&
      end.length - i === 22 + end[i + 20] + 256 * end[i + 21]
    );
    if (!zipHeader || !zipEnd) return new Response('Incomplete or invalid XLSX.', { status: 422 });
  } else {
    const header = await file.slice(0, 5).text();
    const trailer = await file.slice(Math.max(0, file.size - 1024)).text();
    if (header !== '%PDF-' || !trailer.includes('%%EOF')) {
      return new Response('Incomplete or invalid PDF.', { status: 422 });
    }
  }
  const bucket = workbook ? 'crm-team-workbooks' : 'crm-floor-plans';
  const object = workbook ?? (id ? 'catalog/' + id + '.pdf' : 'hall-13.pdf');
  const { error } = await supabase.storage.from(bucket).upload(object, file, {
    contentType,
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
