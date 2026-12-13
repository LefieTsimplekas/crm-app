import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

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

type GmailAttemptKey = { user_id: string; request_id: string };
type ReportDatabase = {
  public: {
    Tables: {
      report_email_gmail_attempts: {
        Row: GmailAttemptKey & { provider_id: string | null };
        Insert: GmailAttemptKey & { provider_id?: string | null };
        Update: { provider_id?: string | null };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      reserve_report_email: { Args: { p_user_id: string }; Returns: boolean };
    };
  };
};

type ReportMessage = {
  to: string;
  subject: string;
  message: string;
  filename: string;
  pdf: string;
  replyTo: string;
};

const utf8 = new TextEncoder();
function encodeUtf8(value: string) {
  return btoa(String.fromCharCode(...utf8.encode(value)));
}
const wrapBase64 = (value: string) => value.match(/.{1,76}/g)?.join("\r\n") ?? "";

function mimeSubject(value: string) {
  const words: string[] = [];
  let part = "";
  for (const char of value) {
    if (utf8.encode(part + char).length > 36) {
      words.push(part);
      part = "";
    }
    part += char;
  }
  words.push(part);
  return words.map((word) => `=?UTF-8?B?${encodeUtf8(word)}?=`).join("\r\n ");
}

function gmailMessage(from: string, mail: ReportMessage) {
  const boundary = `crm-${crypto.randomUUID()}`;
  const filename = encodeURIComponent(mail.filename).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
  const mime = [
    `From: FGEnergy CRM <${from}>`,
    `To: ${mail.to}`,
    `Reply-To: ${mail.replyTo}`,
    `Subject: ${mimeSubject(mail.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(encodeUtf8(mail.message)),
    `--${boundary}`,
    "Content-Type: application/pdf",
    `Content-Disposition: attachment; filename*=UTF-8''${filename}`,
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(mail.pdf),
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return btoa(mime).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sendViaGmail(
  admin: SupabaseClient<ReportDatabase>,
  userId: string,
  requestId: string,
  mail: ReportMessage,
) {
  const from = Deno.env.get("GMAIL_REPORT_FROM")?.trim();
  const clientId = Deno.env.get("GMAIL_OAUTH_CLIENT_ID");
  const clientSecret = Deno.env.get("GMAIL_OAUTH_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GMAIL_OAUTH_REFRESH_TOKEN");
  if (!from || !emailAddress.test(from) || !clientId || !clientSecret || !refreshToken) {
    return json({ error: "not_configured" }, 503);
  }
  const key = { user_id: userId, request_id: requestId };
  const attempts = () => admin.from("report_email_gmail_attempts");
  const { data: previous, error: lookupError } = await attempts().select("provider_id").match(key).maybeSingle();
  if (lookupError) return json({ error: "not_configured" }, 503);
  if (previous) {
    return previous.provider_id ? json({ id: previous.provider_id }) : json({ error: "delivery_unconfirmed" }, 409);
  }

  const authorization = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(7_000),
  }).catch(() => null);
  const access = await authorization?.json().catch(() => null);
  if (!authorization?.ok || typeof access?.access_token !== "string") {
    if (access?.error === "invalid_grant") {
      return json({ error: "gmail_reauthorization_required" }, 502);
    }
    if (access?.error === "invalid_client" || access?.error === "unauthorized_client") {
      return json({ error: "gmail_client_configuration" }, 502);
    }
    if (!authorization || authorization.status === 429 || authorization.status >= 500) {
      return json({ error: "gmail_temporarily_unavailable" }, 503);
    }
    console.error("Report Gmail OAuth failed", authorization.status);
    return json({ error: "gmail_connection_failed" }, 502);
  }

  const raw = gmailMessage(from, mail);
  // Gmail does not offer a request idempotency key. Reserve the attempt before calling it.
  const { data: reserved, error: reserveError } = await attempts()
    .upsert(key, { onConflict: "user_id,request_id", ignoreDuplicates: true })
    .select("request_id")
    .maybeSingle();
  if (reserveError) return json({ error: "not_configured" }, 503);
  if (!reserved) return json({ error: "delivery_unconfirmed" }, 409);

  const result = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${access.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(12_000),
  }).catch(() => null);
  if (result && [400, 401, 403, 404, 429].includes(result.status)) {
    const { error } = await attempts().delete().match(key);
    if (error) return json({ error: "delivery_unconfirmed" }, 502);
    return json({ error: "provider_error" }, 502);
  }
  const sent = await result?.json().catch(() => null);
  if (!result?.ok || typeof sent?.id !== "string") return json({ error: "delivery_unconfirmed" }, 502);

  const { error: updateError } = await attempts().update({ provider_id: sent.id }).match(key);
  if (updateError) console.error("Report Gmail receipt update failed", updateError.code);
  return json({ id: sent.id });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return json({ error: "not_authenticated" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const authKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const senderDomain = Deno.env.get("REPORT_EMAIL_USER_DOMAIN")?.trim().toLowerCase();
  if (!url || !authKey || !serviceKey || !senderDomain) {
    return json({ error: "not_configured" }, 503);
  }

  try {
    const auth = createClient(url, authKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user) return json({ error: "not_authenticated" }, 401);
    const { data: canEdit, error: accessError } = await auth.rpc("crm_can_edit");
    if (accessError) return json({ error: "access_unavailable" }, 503);
    if (canEdit !== true) return json({ error: "read_only" }, 403);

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

    const gmailOwner = Deno.env.get("GMAIL_REPORT_OWNER")?.trim().toLowerCase();
    const useGmail = replyTo.toLowerCase() === gmailOwner;
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("REPORT_EMAIL_FROM")?.trim();
    if (!useGmail && (!resendKey || !from)) return json({ error: "not_configured" }, 503);

    const admin = createClient<ReportDatabase>(url, serviceKey);
    const { data: reserved, error: quotaError } = await admin.rpc("reserve_report_email", { p_user_id: user.id });
    if (quotaError) {
      console.error("Report email quota failed", quotaError.code);
      return json({ error: "not_configured" }, 503);
    }
    if (!reserved) return json({ error: "rate_limited" }, 429);

    if (useGmail) {
      return await sendViaGmail(admin, user.id, requestId, {
        replyTo, to, subject: subject.trim(), message: message.trim(), filename, pdf,
      });
    }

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
