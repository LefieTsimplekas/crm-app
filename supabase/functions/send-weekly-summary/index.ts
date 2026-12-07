import { timingSafeEqual } from "node:crypto";

type Summary = {
  week_start: string;
  period_start: string;
  period_end: string;
  new_leads: number;
  new_confirmed: number;
  halls: { hall: string; amount: number; confirmed: number; missing: number }[];
  expiring: {
    company: string;
    hall: string;
    stand: string;
    expires_on: string;
  }[];
};

const money = new Intl.NumberFormat("el-GR", {
  style: "currency",
  currency: "EUR",
});
const date = new Intl.DateTimeFormat("el-GR", {
  dateStyle: "short",
  timeZone: "UTC",
});
const formatDate = (iso: string) => date.format(new Date(iso));
const encoder = new TextEncoder();
const crmUrl = "https://lefietsimplekas.github.io/crm-app/";

function summaryText(summary: Summary) {
  return [
    `Προηγούμενη εβδομάδα (${formatDate(summary.period_start)} – ${
      formatDate(summary.period_end)
    })`,
    `Νέα leads: ${summary.new_leads}`,
    `Νέοι επιβεβαιωμένοι εκθέτες: ${summary.new_confirmed}`,
    "",
    "Συμφωνημένο ποσό ανά περίπτερο (χωρίς ΦΠΑ)",
    ...(summary.halls.length
      ? summary.halls.map(({ hall, amount, confirmed, missing }) =>
        `• ${hall}: ${
          money.format(amount)
        } · ${confirmed} επιβεβαιωμένοι · ${missing} χωρίς ποσό`
      )
      : ["Δεν υπάρχουν επιβεβαιωμένοι εκθέτες."]),
    "",
    "Κρατήσεις που λήγουν αυτή την εβδομάδα",
    ...(summary.expiring.length
      ? summary.expiring.map(({ company, hall, stand, expires_on }) =>
        `• ${formatDate(expires_on)} · ${company} · ${hall}, stand ${stand}`
      )
      : ["Δεν υπάρχουν κρατήσεις που λήγουν αυτή την εβδομάδα."]),
    "",
    "Οι επιβεβαιώσεις καταγράφονται για την αναφορά από την εγκατάστασή της.",
    `Παρακολούθηση στο CRM: ${crmUrl}`,
  ].join("\n");
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }

  const secret = Deno.env.get("WEEKLY_CRM_CRON_SECRET");
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = encoder.encode(authorization);
  const expected = encoder.encode(`Bearer ${secret}`);
  if (
    !secret || supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  ) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("REPORT_EMAIL_FROM")?.trim();
  const to = Deno.env.get("WEEKLY_CRM_EMAIL_TO")?.trim();
  const year = Deno.env.get("WEEKLY_CRM_EMAIL_YEAR") ?? "";
  if (
    !url || !serviceKey || !resendKey || !from ||
    !to || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to) ||
    !/^20\d{2}$/.test(year)
  ) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  const dbHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };

  let step = "prepare_report";
  try {
    const report = await fetch(
      `${url}/rest/v1/rpc/prepare_weekly_crm_email`,
      {
        method: "POST",
        headers: dbHeaders,
        body: JSON.stringify({ p_year: Number(year) }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!report.ok) throw new Error(String(report.status));
    const summary: Summary | null = await report.json();
    if (!summary) return Response.json({ status: "skipped" });

    step = "send_report";
    const delivery = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `weekly-crm/${year}/${summary.week_start}`,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `FGEnergy ${year} | Εβδομαδιαία ενημέρωση CRM · ${
          formatDate(summary.period_end)
        }`,
        text: summaryText(summary),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!delivery.ok) throw new Error(String(delivery.status));
    await delivery.body?.cancel();

    step = "save_delivery_status";
    const saved = await fetch(
      `${url}/rest/v1/weekly_crm_email_runs?year=eq.${year}&week_start=eq.${summary.week_start}&accepted_at=is.null`,
      {
        method: "PATCH",
        headers: dbHeaders,
        body: JSON.stringify({ accepted_at: new Date().toISOString() }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!saved.ok) throw new Error(String(saved.status));

    return Response.json({ status: "accepted" });
  } catch (error) {
    // Log the failed step without including any data from the report or recipient.
    console.error(
      step,
      error instanceof Error ? error.name : "UnexpectedError",
      error instanceof Error && /^\d{3}$/.test(error.message)
        ? error.message
        : "",
    );
    return Response.json({ error: step }, { status: 502 });
  }
});
