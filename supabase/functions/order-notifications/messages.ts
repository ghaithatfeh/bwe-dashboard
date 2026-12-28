// Turns a claimed notification into a Twilio content template and its
// variables. The texts are in create-templates.ts; keep the numbering in sync.

export type Locale = "ar" | "en" | "fr";
export type OrderStatus = "new" | "confirmed" | "processing" | "delivering" | "completed" | "cancelled";

/** A row of claim_order_notifications(). */
export interface OrderNotification {
  id: number;
  order_id: number;
  recipient: "customer" | "owner";
  order_status: OrderStatus;
  placed: boolean;
  phone: string;
  actor_name: string | null;
  locale: Locale;
  customer_name: string;
  total: number | null;
  boxes: number;
}

const OWNER_LOCALE: Locale = "ar";

export const TEMPLATE_KEYS = [
  "customer_placed_ar",
  "customer_placed_en",
  "customer_placed_fr",
  "customer_status_ar",
  "customer_status_en",
  "customer_status_fr",
  `owner_placed_${OWNER_LOCALE}`,
  `owner_status_${OWNER_LOCALE}`,
];

// Same wording as the website.
const STATUS_LABELS: Record<Locale, Record<OrderStatus, string>> = {
  ar: {
    new: "جديد",
    confirmed: "مؤكد",
    processing: "قيد التجهيز",
    delivering: "قيد التوصيل",
    completed: "مكتمل",
    cancelled: "ملغى",
  },
  en: {
    new: "New",
    confirmed: "Confirmed",
    processing: "Processing",
    delivering: "Out for delivery",
    completed: "Completed",
    cancelled: "Cancelled",
  },
  fr: {
    new: "Nouvelle",
    confirmed: "Confirmée",
    processing: "En préparation",
    delivering: "En livraison",
    completed: "Livrée",
    cancelled: "Annulée",
  },
};

const WORDS: Record<Locale, { currency: string; total: string; toConfirm: string }> = {
  ar: { currency: "درهم", total: "المجموع", toConfirm: "سيتم تأكيده" },
  en: { currency: "MAD", total: "total", toConfirm: "to be confirmed" },
  fr: { currency: "MAD", total: "total", toConfirm: "à confirmer" },
};

const formatTotal = (total: number | null, locale: Locale) => {
  if (total === null) return WORDS[locale].toConfirm;
  const amount = new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-US", {
    minimumFractionDigits: Number.isInteger(total) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(total);
  return `${amount} ${WORDS[locale].currency}`;
};

/** WhatsApp rejects empty variables and ones with line breaks or long runs of spaces. */
const clean = (value: string) => value.replace(/\s+/g, " ").trim() || "-";

export const buildMessage = (n: OrderNotification) => {
  const locale = n.recipient === "owner" ? OWNER_LOCALE : n.locale;
  const total = formatTotal(n.total, locale);
  const status = STATUS_LABELS[locale][n.order_status];

  let values: string[];
  if (n.placed) {
    values =
      n.recipient === "owner"
        ? [String(n.order_id), n.customer_name, String(n.boxes), total]
        : [n.customer_name, String(n.order_id), String(n.boxes), total];
  } else if (n.recipient === "owner") {
    values = [String(n.order_id), n.customer_name, status, n.actor_name ?? ""];
  } else {
    // The price is final once the order is confirmed, so that message shows it.
    const withTotal = n.order_status === "confirmed" ? `${status} (${WORDS[locale].total}: ${total})` : status;
    values = [n.customer_name, String(n.order_id), withTotal];
  }

  return {
    template: `${n.recipient}_${n.placed ? "placed" : "status"}_${locale}`,
    variables: Object.fromEntries(values.map((value, i) => [String(i + 1), clean(value)])),
  };
};
