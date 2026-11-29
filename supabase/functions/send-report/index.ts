import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const maxPdfBytes = 5 * 1024 * 1024;
const maxBodyBytes = Math.ceil(maxPdfBytes / 3) * 4 + 32 * 1024;
const emailAddress = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: cors });

async function readPayload(req: Request): Promise<unknown> {
  const reader = req.body?.getReader();
  if (!reader) throw new SyntaxError();
  const decoder = new TextDecoder();
  let size = 0;
  let raw = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) {
        await reader.cancel();
        throw new RangeError();
      }
      raw += decoder.decode(value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return json({ error: "not_authenticated" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const authKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("REPORT_EMAIL_FROM")?.trim();
  const senderDomain = Deno.env.get("REPORT_EMAIL_USER_DOMAIN")?.trim().toLowerCase();
  if (!url || !authKey || !serviceKey || !resendKey || !from || !senderDomain) {
    return json({ error: "not_configured" }, 503);
  }

  try {
    const auth = createClient(url, authKey);
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user) return json({ error: "not_authenticated" }, 401);

    const replyTo = user.email;
    if (!user.email_confirmed_at || !replyTo || !emailAddress.test(replyTo) ||
      replyTo.split("@")[1].toLowerCase() !== senderDomain) {
      return json({ error: "sender_not_allowed" }, 403);
    }

    let input: unknown;
    try {
      input = await readPayload(req);
    } catch (error) {
      return error instanceof RangeError ? json({ error: "pdf_too_large" }, 413) : json({ error: "invalid_input" }, 400);
    }
    if (!input || typeof input !== "object") return json({ error: "invalid_input" }, 400);
    const { to, subject, message, filename, pdf, requestId } = input as Record<string, unknown>;
    if (typeof to !== "string" || to.length > 254 || !emailAddress.test(to) ||
      typeof subject !== "string" || !subject.trim() || subject.length > 180 || /[\r\n]/.test(subject) ||
      typeof message !== "string" || !message.trim() || message.length > 4000 ||
      typeof filename !== "string" || filename.length > 180 || /[\\/\x00-\x1f\x7f]/.test(filename) ||
      !filename.endsWith(".pdf") || typeof requestId !== "string" || !uuid.test(requestId) ||
      typeof pdf !== "string" || !pdf.startsWith("JVBERi0") || !/^[A-Za-z0-9+/]+={0,2}$/.test(pdf) || pdf.length % 4 !== 0) {
      return json({ error: "invalid_input" }, 400);
    }
    const padding = pdf.endsWith("==") ? 2 : pdf.endsWith("=") ? 1 : 0;
    if (pdf.length / 4 * 3 - padding > maxPdfBytes) return json({ error: "pdf_too_large" }, 413);

    const admin = createClient(url, serviceKey);
    const { data: reserved, error: quotaError } = await admin.rpc("reserve_report_email", { p_user_id: user.id });
    if (quotaError) {
      console.error("Report email quota failed", quotaError.code);
      return json({ error: "not_configured" }, 503);
    }
    if (!reserved) return json({ error: "rate_limited" }, 429);

    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `crm-report/${user.id}/${requestId}`,
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: replyTo,
        subject: subject.trim(),
        text: message.trim(),
        attachments: [{ filename, content: pdf }],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const response = await result.json().catch(() => null);
    if (!result.ok || typeof response?.id !== "string") {
      console.error("Report email provider response", result.status);
      return json({ error: result.status === 409 || result.status >= 500 ? "unknown_delivery" : "provider_error" }, 502);
    }
    return json({ id: response.id });
  } catch {
    return json({ error: "unknown_delivery" }, 502);
  }
});
