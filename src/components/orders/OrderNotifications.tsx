import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Badge } from "@/components/ui/badge";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { formatDate } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";

type OrderNotification = Database["public"]["Tables"]["order_notifications"]["Row"];

const STATE_CLASSES: Record<string, string> = {
  delivered: "border-transparent bg-green-100 text-green-800 hover:bg-green-100",
  failed: "border-transparent bg-red-100 text-red-800 hover:bg-red-100",
};
const DEFAULT_STATE_CLASS = "border-transparent bg-gray-200 text-gray-700 hover:bg-gray-200";

const REFRESH_INTERVAL_MS = 30_000;

interface OrderNotificationsProps {
  orderId: number;
  /** Changes when the order does, which may have queued new messages. */
  refreshKey: string;
}

/** WhatsApp messages about one order. Hidden when there are none. */
export function OrderNotifications({ orderId, refreshKey }: OrderNotificationsProps) {
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState<OrderNotification[]>([]);

  // Messages are sent and delivered without the order itself changing.
  const [refreshCount, setRefreshCount] = useState(0);
  useAutoRefresh(() => setRefreshCount((count) => count + 1), REFRESH_INTERVAL_MS);

  useEffect(() => {
    let active = true;
    supabase
      .from("order_notifications")
      .select("*")
      .eq("order_id", orderId)
      .order("id", { ascending: true })
      .then(({ data, error }) => {
        // Only extra information, so a failed load doesn't interrupt the admin.
        if (error) console.error("Could not load order notifications:", error);
        else if (active) setNotifications(data);
      });
    return () => {
      active = false;
    };
  }, [orderId, refreshKey, refreshCount]);

  if (notifications.length === 0) return null;

  return (
    <div className="space-y-2 text-sm">
      <p className="text-muted-foreground">{t("orders.notifications.title")}</p>
      <ul className="border rounded-lg divide-y">
        {notifications.map((n) => (
          <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <span className="font-medium">
              {n.placed ? t("orders.notifications.placed") : t(`orders.statuses.${n.order_status}`)}
            </span>
            <span className="text-muted-foreground">
              {t(`orders.notifications.${n.recipient === "owner" ? "owner" : "customer"}`)}{" "}
              <span dir="ltr">{formatPhone(n.phone)}</span>
            </span>
            <span className="text-muted-foreground ms-auto">{formatDate(n.updated_at, "PPp")}</span>
            <Badge className={STATE_CLASSES[n.state] ?? DEFAULT_STATE_CLASS}>
              {t(`orders.notifications.states.${n.state as "pending"}`)}
            </Badge>
            {n.state === "failed" && n.error && (
              <span className="basis-full text-xs text-destructive" dir="ltr">
                {n.error}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
