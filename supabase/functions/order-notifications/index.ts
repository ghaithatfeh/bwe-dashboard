// Sends the WhatsApp messages queued in public.order_notifications.
//
//   POST /order-notifications              called by pg_cron, sends what is due
//   POST /order-notifications/status?id=…  called by Twilio with delivery reports
//
// Neither caller has a Supabase JWT, so each request is checked here instead:
// a shared secret, or Twilio's signature.
// Deploy with: supabase functions deploy order-notifications --no-verify-jwt
// Setup: see README.md.
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildMessage, type OrderNotification, TEMPLATE_KEYS } from "./messages.ts";

const BATCH_SIZE = 20;

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing secret ${name}`);
  return value;
};

const service = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

// Built from SUPABASE_URL because req.url shows the internal address.
const statusUrl = (id: string) => `${env("SUPABASE_URL")}/functions/v1/order-notifications/status?id=${id}`;

const loadConfig = () => {
  const templates: Record<string, string> = JSON.parse(env("TWILIO_TEMPLATES"));
  const missing = TEMPLATE_KEYS.filter((key) => !templates[key]);
  if (missing.length > 0) throw new Error(`TWILIO_TEMPLATES has no ${missing.join(", ")}`);
  return {
    accountSid: env("TWILIO_ACCOUNT_SID"),
    authToken: env("TWILIO_AUTH_TOKEN"),
    from: env("TWILIO_FROM"),
    templates,
  };
};

type Config = ReturnType<typeof loadConfig>;
type SendResult = { sid: string } | { error: string; retry: boolean };

const send = async (config: Config, notification: OrderNotification): Promise<SendResult> => {
  const { template, variables } = buildMessage(notification);
  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${config.accountSid}:${config.authToken}`)}` },
      body: new URLSearchParams({
        From: config.from,
        To: `whatsapp:${notification.phone}`,
        ContentSid: config.templates[template],
        ContentVariables: JSON.stringify(variables),
        StatusCallback: statusUrl(String(notification.id)),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.sid) return { sid: result.sid };
    return {
      error: `Twilio ${result.code ?? response.status}: ${result.message ?? "request failed"}`,
      retry: response.status === 429 || response.status >= 500,
    };
  } catch (error) {
    return { error: String(error), retry: true };
  }
};

const sendDue = async (req: Request) => {
  if (req.headers.get("x-notifications-secret") !== env("NOTIFICATIONS_SECRET")) {
    return new Response("Not authorized", { status: 403 });
  }
  // Checked before claiming, so a missing secret does not use up attempts.
  const config = loadConfig();
  const supabase = service();

  const { data, error } = await supabase.rpc("claim_order_notifications", { p_limit: BATCH_SIZE });
  if (error) throw error;

  await Promise.all(
    (data as OrderNotification[]).map(async (notification) => {
      const result = await send(config, notification);
      const { error } = await supabase.rpc(
        "finish_order_notification",
        "sid" in result
          ? { p_id: notification.id, p_provider_id: result.sid }
          : { p_id: notification.id, p_error: result.error, p_retry: result.retry },
      );
      if (error) console.error(`Could not save the result of notification ${notification.id}:`, error);
    }),
  );
  return Response.json({ processed: data.length });
};

/** https://www.twilio.com/docs/usage/webhooks/webhooks-security */
const isFromTwilio = async (signature: string, url: string, params: URLSearchParams) => {
  const encoder = new TextEncoder();
  const payload = url + [...params].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => k + v).join("");
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env("TWILIO_AUTH_TOKEN")),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["verify"],
  );
  try {
    const bytes = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify("HMAC", key, bytes, encoder.encode(payload));
  } catch {
    return false; // Not base64.
  }
};

const saveDeliveryReport = async (req: Request) => {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const params = new URLSearchParams(await req.text());
  const signature = req.headers.get("x-twilio-signature") ?? "";
  if (!/^\d+$/.test(id) || !(await isFromTwilio(signature, statusUrl(id), params))) {
    return new Response("Not authorized", { status: 403 });
  }

  const status = params.get("MessageStatus") ?? "";
  const delivered = status === "delivered" || status === "read";
  if (delivered || status === "failed" || status === "undelivered") {
    const { error } = await service().rpc("report_order_notification", {
      p_id: Number(id),
      p_provider_id: params.get("MessageSid"),
      p_delivered: delivered,
      p_error: delivered ? null : `Twilio ${params.get("ErrorCode") ?? status}`,
    });
    if (error) throw error;
  }
  return new Response(null, { status: 204 });
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  try {
    return new URL(req.url).pathname.endsWith("/status") ? await saveDeliveryReport(req) : await sendDue(req);
  } catch (error) {
    console.error(error);
    return new Response("Internal error", { status: 500 });
  }
});
