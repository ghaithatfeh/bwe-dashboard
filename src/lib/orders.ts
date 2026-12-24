import type { Database } from "@/integrations/supabase/types";
import type { ProductColor } from "@/lib/colors";
import i18n from "@/i18n";

export type OrderStatus = Database["public"]["Enums"]["order_status"];
export type Order = Database["public"]["Tables"]["orders"]["Row"];
export type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
export type OrderWithItems = Order & { order_items: OrderItem[] };

/** What the order dialog needs from the catalog to edit items. */
export type OrderProduct = Pick<
  Database["public"]["Tables"]["products"]["Row"],
  "id" | "code" | "title_en" | "title_ar" | "title_fr" | "price"
> & { image_url: string | null; colors: ProductColor[] };

export interface NewOrderItem {
  product: OrderProduct;
  /** Number of boxes. */
  quantity: number;
  /** A value from the product's colors, or null if it has none. */
  color: string | null;
}

/** Most boxes of one item, as enforced by the database. */
export const MAX_BOXES = 10000;

/** The forward path; "cancelled" sits outside it. */
export const ORDER_FLOW: OrderStatus[] = ["new", "confirmed", "processing", "delivering", "completed"];

export const ORDER_STATUSES: OrderStatus[] = [...ORDER_FLOW, "cancelled"];

// Status labels and action names are translated: see `orders.statuses` and
// `orders.actions` in src/i18n/locales.

export const ORDER_STATUS_CLASSES: Record<OrderStatus, string> = {
  new: "border-transparent bg-blue-100 text-blue-800 hover:bg-blue-100",
  confirmed: "border-transparent bg-indigo-100 text-indigo-800 hover:bg-indigo-100",
  processing: "border-transparent bg-amber-100 text-amber-800 hover:bg-amber-100",
  delivering: "border-transparent bg-orange-100 text-orange-800 hover:bg-orange-100",
  completed: "border-transparent bg-green-100 text-green-800 hover:bg-green-100",
  cancelled: "border-transparent bg-gray-200 text-gray-700 hover:bg-gray-200",
};

// These mirror the rules enforced by the admin_* order functions in the database.

export const nextStatus = (status: OrderStatus): OrderStatus | null => {
  const index = ORDER_FLOW.indexOf(status);
  return index >= 0 && index < ORDER_FLOW.length - 1 ? ORDER_FLOW[index + 1] : null;
};

/** One step back; null for new and cancelled orders. */
export const previousStatus = (status: OrderStatus): OrderStatus | null =>
  ORDER_FLOW[ORDER_FLOW.indexOf(status) - 1] ?? null;

export const canCancel = (status: OrderStatus) => status !== "completed" && status !== "cancelled";

/** Items can only be changed before the order is confirmed. */
export const canEditItems = (status: OrderStatus) => status === "new";

export const hasMissingPrices = (order: OrderWithItems) =>
  order.order_items.some((item) => item.unit_price == null);

export const totalBoxes = (order: OrderWithItems) =>
  order.order_items.reduce((sum, item) => sum + item.quantity, 0);

export const formatMAD = (value: number) =>
  new Intl.NumberFormat(i18n.language === "ar" ? "ar-MA" : "en-MA", {
    style: "currency",
    currency: "MAD",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
