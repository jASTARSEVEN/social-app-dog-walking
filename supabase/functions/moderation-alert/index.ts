import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const MODERATION_ALERT_WEBHOOK_URL = Deno.env.get('MODERATION_ALERT_WEBHOOK_URL') ?? '';
const MODERATION_ALERT_EMAIL_TO = Deno.env.get('MODERATION_ALERT_EMAIL_TO') ?? '';
const MODERATION_ALERT_EMAIL_FROM =
  Deno.env.get('MODERATION_ALERT_EMAIL_FROM') ?? 'noreply@pawchio.app';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';

async function sendWebhookAlert(payload: Record<string, unknown>) {
  if (!MODERATION_ALERT_WEBHOOK_URL) {
    return;
  }
  await fetch(MODERATION_ALERT_WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

async function sendResendEmail(payload: Record<string, unknown>) {
  if (!RESEND_API_KEY || !MODERATION_ALERT_EMAIL_TO) {
    return;
  }

  const reportId = typeof payload.reportId === 'string' ? payload.reportId : 'unknown';
  const eventType = typeof payload.eventType === 'string' ? payload.eventType : 'moderation_event';
  const prettyBody = JSON.stringify(payload, null, 2);
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: MODERATION_ALERT_EMAIL_FROM,
      to: [MODERATION_ALERT_EMAIL_TO],
      subject: `[Pawchio Moderation] ${eventType} (${reportId})`,
      text: [
        'A moderation event was created and needs review within 24 hours.',
        '',
        prettyBody,
      ].join('\n'),
    }),
  });
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const payload = (await req.json()) as Record<string, unknown>;
  await Promise.allSettled([sendWebhookAlert(payload), sendResendEmail(payload)]);
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
    status: 200,
  });
});
