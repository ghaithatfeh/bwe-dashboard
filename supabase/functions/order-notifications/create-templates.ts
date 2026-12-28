// Creates the WhatsApp templates in Twilio and submits them for approval.
//
//   deno run --allow-net=content.twilio.com create-templates.ts
//   deno run create-templates.ts --preview     only shows the texts
//
// Safe to run again: existing templates are kept, and it shows where their
// approval stands. The Auth Token is only sent to Twilio, never saved.
import { TEMPLATE_KEYS } from "./messages.ts";

interface Template {
  language: "ar" | "en" | "fr";
  body: string;
  /** Example values for {{1}}, {{2}}, …, shown to WhatsApp's reviewers. */
  samples: string[];
}

// The order of the variables must match buildMessage() in messages.ts.
const TEMPLATES: Record<string, Template> = {
  // Order number, customer name, boxes, total.
  owner_placed_ar: {
    language: "ar",
    body: `طلب جديد رقم {{1}} من {{2}}.
عدد الصناديق: {{3}}
المجموع: {{4}}
افتح لوحة التحكم لمراجعة الطلب.`,
    samples: ["125", "أحمد بناني", "12", "1,450 درهم"],
  },
  // Order number, customer name, new status, admin name.
  owner_status_ar: {
    language: "ar",
    body: `تحديث على الطلب رقم {{1}} للعميل {{2}}.
الحالة الجديدة: {{3}}
تم التغيير بواسطة: {{4}}
افتح لوحة التحكم لعرض التفاصيل.`,
    samples: ["125", "أحمد بناني", "قيد التوصيل", "سارة"],
  },
  // Customer name, order number, boxes, total.
  customer_placed_ar: {
    language: "ar",
    body: `مرحبًا {{1}}، لقد استلمنا طلبك رقم {{2}} من Best World Emballage.
عدد الصناديق: {{3}}
المجموع: {{4}}
سنتواصل معك لتأكيد الطلب.`,
    samples: ["أحمد بناني", "125", "12", "1,450 درهم"],
  },
  customer_placed_en: {
    language: "en",
    body: `Hello {{1}}, we received your order #{{2}} from Best World Emballage.
Boxes: {{3}}
Total: {{4}}
We will contact you to confirm it.`,
    samples: ["Ahmed Bennani", "125", "12", "1,450 MAD"],
  },
  customer_placed_fr: {
    language: "fr",
    body: `Bonjour {{1}}, nous avons bien reçu votre commande n° {{2}} chez Best World Emballage.
Cartons : {{3}}
Total : {{4}}
Nous vous contacterons pour la confirmer.`,
    samples: ["Ahmed Bennani", "125", "12", "1 450 MAD"],
  },
  // Customer name, order number, new status.
  customer_status_ar: {
    language: "ar",
    body: `مرحبًا {{1}}، هناك تحديث على طلبك رقم {{2}} من Best World Emballage.
الحالة: {{3}}
يمكنك متابعة طلبك من حسابك على موقعنا.`,
    samples: ["أحمد بناني", "125", "قيد التوصيل"],
  },
  customer_status_en: {
    language: "en",
    body: `Hello {{1}}, there is an update on your order #{{2}} from Best World Emballage.
Status: {{3}}
You can follow your order from your account on our website.`,
    samples: ["Ahmed Bennani", "125", "Out for delivery"],
  },
  customer_status_fr: {
    language: "fr",
    body: `Bonjour {{1}}, il y a du nouveau pour votre commande n° {{2}} chez Best World Emballage.
Statut : {{3}}
Vous pouvez suivre votre commande depuis votre compte sur notre site.`,
    samples: ["Ahmed Bennani", "125", "En livraison"],
  },
};

const API = "https://content.twilio.com/v1/Content";

const fail = (message: string): never => {
  console.error(`\n${message}`);
  Deno.exit(1);
};

const preview = () => {
  for (const [name, { body, samples }] of Object.entries(TEMPLATES)) {
    console.log(`\n--- ${name}\n${body.replace(/\{\{(\d+)\}\}/g, (_, n) => samples[Number(n) - 1])}`);
  }
};

/** Like prompt(), but does not show what is typed or pasted. */
const promptHidden = async (label: string) => {
  if (!Deno.stdin.isTerminal()) return fail("Run this in a terminal, so the Auth Token can be typed safely.");
  await Deno.stdout.write(new TextEncoder().encode(`${label} `));
  Deno.stdin.setRaw(true);
  let value = "";
  try {
    const buffer = new Uint8Array(1024);
    while (true) {
      const length = await Deno.stdin.read(buffer);
      if (length === null) return value;
      for (const char of new TextDecoder().decode(buffer.subarray(0, length))) {
        if (char === "\r" || char === "\n") return value;
        if (char === "\x03") return fail("Cancelled.");
        value = char === "\x7f" ? value.slice(0, -1) : value + char;
      }
    }
  } finally {
    Deno.stdin.setRaw(false);
    console.log();
  }
};

const missing = TEMPLATE_KEYS.filter((key) => !TEMPLATES[key]);
if (missing.length > 0) fail(`No text for ${missing.join(", ")}`);

preview();
if (Deno.args.includes("--preview")) Deno.exit(0);

console.log("\nBoth values are on the first page of the Twilio Console. The token stays hidden while you paste it.");
const accountSid = prompt("Account SID (AC…):")?.trim() ?? "";
if (!/^AC[0-9a-f]{32}$/i.test(accountSid)) fail("That is not an Account SID: it starts with AC and has 34 characters.");
const authToken = (await promptHidden("Auth Token (hidden):")).trim();
if (!authToken) fail("No Auth Token entered.");

const call = async (url: string, body?: unknown) => {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) return fail("Twilio refused the Account SID or Auth Token.");
  if (!response.ok) throw new Error(`Twilio ${result.code ?? response.status}: ${result.message ?? "request failed"}`);
  return result;
};

interface Content {
  sid: string;
  friendly_name: string;
  types: Record<string, { body?: string }>;
}

const existing = new Map<string, Content>();
for (let url: string | null = `${API}?PageSize=100`; url; ) {
  const page = await call(url);
  for (const content of page.contents as Content[]) {
    if (content.friendly_name in TEMPLATES) existing.set(content.friendly_name, content);
  }
  url = page.meta.next_page_url;
}

// A template with one of our names but another text could have other variables.
for (const [name, content] of existing) {
  if (content.types["twilio/text"]?.body !== TEMPLATES[name].body) {
    fail(`Twilio already has "${name}" (${content.sid}) with a different text. Delete it there, then run this again.`);
  }
}

const toCreate = Object.keys(TEMPLATES).filter((name) => !existing.has(name));
if (toCreate.length > 0) {
  console.log(`\nThis creates ${toCreate.length} templates in Twilio and submits them to WhatsApp:\n  ${toCreate.join("\n  ")}`);
  if (!confirm("Continue?")) fail("Nothing was created.");
}

const sids: Record<string, string> = {};
const states: Record<string, string> = {};
for (const [name, { language, body, samples }] of Object.entries(TEMPLATES)) {
  try {
    const content: Content =
      existing.get(name) ??
      (await call(API, {
        friendly_name: name,
        language,
        variables: Object.fromEntries(samples.map((sample, i) => [String(i + 1), sample])),
        types: { "twilio/text": { body } },
      }));
    sids[name] = content.sid;

    // Also submits templates left over from a run that stopped halfway.
    const url = `${API}/${content.sid}/ApprovalRequests`;
    let approval = existing.has(name) ? (await call(url)).whatsapp : null;
    if (!approval?.status || approval.status === "unsubmitted") {
      approval = await call(`${url}/whatsapp`, { name, category: "UTILITY" });
    }
    states[name] = [approval.status, approval.category !== "UTILITY" && approval.category, approval.rejection_reason]
      .filter(Boolean)
      .join(", ");
  } catch (error) {
    states[name] = `FAILED: ${error instanceof Error ? error.message : error}`;
  }
}

console.log("\nApproval status:");
for (const name of Object.keys(TEMPLATES)) console.log(`  ${name.padEnd(20)} ${sids[name] ?? "-"}  ${states[name]}`);

if (Object.values(states).some((state) => state.startsWith("FAILED"))) {
  fail("Some templates failed. Fix the problem above and run this again: finished ones are kept.");
}
console.log(`\nTWILIO_TEMPLATES for Supabase:\n${JSON.stringify(sids)}`);
console.log("\nRun this again to check the approval. Messages can be sent once all of them are approved.");
