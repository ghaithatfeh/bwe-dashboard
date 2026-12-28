import { useState } from "react";
import { ArrowRight, RotateCcw, Trash2, Undo2, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AddOrderItem } from "@/components/orders/AddOrderItem";
import { ColorLabel, ColorSelect } from "@/components/orders/ColorSelect";
import { EditableNumber } from "@/components/orders/EditableNumber";
import { OrderNotifications } from "@/components/orders/OrderNotifications";
import { OrderStatusBadge } from "@/components/orders/OrderStatusBadge";
import { normalizeColors } from "@/lib/colors";
import {
  type NewOrderItem,
  type OrderItem,
  type OrderProduct,
  type OrderStatus,
  type OrderWithItems,
  MAX_BOXES,
  canCancel,
  canEditItems,
  formatMAD,
  hasMissingPrices,
  nextStatus,
  previousStatus,
} from "@/lib/orders";
import { formatPhone } from "@/lib/phone";
import { formatDate } from "@/lib/dates";
import { localizedField } from "@/lib/localized";
import { useTranslation } from "react-i18next";
import { useLanguage } from "@/i18n";

interface OrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: OrderWithItems | null;
  onSetStatus: (order: OrderWithItems, status: OrderStatus) => void;
  onRestore: (order: OrderWithItems) => void;
  /** Moves the order back one step. */
  onRevert: (order: OrderWithItems) => void;
  /** Catalog for editing items; empty until loaded. */
  products: OrderProduct[];
  // These resolve to whether the change was saved.
  onSetPrice: (item: OrderItem, price: number) => Promise<boolean>;
  onSetQuantity: (item: OrderItem, quantity: number) => Promise<boolean>;
  onSetColor: (item: OrderItem, color: string) => Promise<boolean>;
  onAddItem: (order: OrderWithItems, item: NewOrderItem) => Promise<boolean>;
  onRemoveItem: (item: OrderItem) => Promise<boolean>;
}

export function OrderDialog({
  open,
  onOpenChange,
  order,
  onSetStatus,
  onRestore,
  onRevert,
  products,
  onSetPrice,
  onSetQuantity,
  onSetColor,
  onAddItem,
  onRemoveItem,
}: OrderDialogProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  // Item whose color or removal is being saved.
  const [savingItemId, setSavingItemId] = useState<number | null>(null);

  if (!order) return null;

  const next = nextStatus(order.status);
  const previous = previousStatus(order.status);
  const missingPrices = hasMissingPrices(order);
  const editable = canEditItems(order.status);
  const onlyOneItem = order.order_items.length === 1;

  const saveItem = async (item: OrderItem, save: () => Promise<boolean>) => {
    setSavingItemId(item.id);
    await save();
    setSavingItemId(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            {t("orders.orderNumber", { id: order.id })}
            <OrderStatusBadge status={order.status} />
          </DialogTitle>
          <DialogDescription>
            {t("orders.placed", { date: formatDate(order.created_at, "PPpp") })}
            {order.updated_at !== order.created_at &&
              t("orders.lastUpdated", { date: formatDate(order.updated_at, "PPpp") })}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-3 text-sm">
          <div>
            <p className="text-muted-foreground">{t("orders.customer")}</p>
            <p className="font-medium">{order.customer_name}</p>
          </div>
          <div>
            <p className="text-muted-foreground">{t("orders.phone")}</p>
            <p className="font-medium">
              <a href={`tel:${formatPhone(order.phone)}`} className="hover:underline">
                {formatPhone(order.phone)}
              </a>
            </p>
          </div>
          <div className="sm:col-span-3">
            <p className="text-muted-foreground">{t("orders.deliveryAddress")}</p>
            <p className="font-medium whitespace-pre-line">{order.address}</p>
          </div>
          {order.notes && (
            <div className="sm:col-span-3">
              <p className="text-muted-foreground">{t("orders.notes")}</p>
              <p className="whitespace-pre-line">{order.notes}</p>
            </div>
          )}
        </div>

        <div className="border rounded-lg overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("orders.product")}</TableHead>
                <TableHead>{t("orders.color")}</TableHead>
                <TableHead className="text-end">{t("orders.boxes")}</TableHead>
                <TableHead className="text-end">{t("orders.pcsPerBox")}</TableHead>
                <TableHead className="text-end">{t("orders.pricePerBox")}</TableHead>
                <TableHead className="text-end">{t("orders.total")}</TableHead>
                {editable && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {order.order_items.map((item) => {
                const [color] = normalizeColors(item.color ? [item.color] : []);
                const productColors =
                  (editable && products.find((p) => p.id === item.product_id)?.colors) || [];
                // Keep showing the ordered color even if the product no longer has it.
                const colorOptions =
                  color && productColors.length > 0 && !productColors.some((c) => c.value === color.value)
                    ? [color, ...productColors]
                    : productColors;

                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {item.image_url && (
                          <img src={item.image_url} alt="" className="h-10 w-10 rounded object-cover" />
                        )}
                        <div>
                          <p className="font-medium">{localizedField(item, "title", lang)}</p>
                          <p className="text-xs text-muted-foreground" dir="ltr">{item.product_code}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {colorOptions.length > 0 ? (
                        <ColorSelect
                          colors={colorOptions}
                          value={color?.value ?? ""}
                          disabled={savingItemId === item.id}
                          onChange={(value) => saveItem(item, () => onSetColor(item, value))}
                        />
                      ) : color ? (
                        <ColorLabel color={color} />
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-end">
                      {editable ? (
                        <EditableNumber
                          value={item.quantity}
                          display={String(item.quantity)}
                          label={t("orders.changeQuantity")}
                          min={1}
                          max={MAX_BOXES}
                          step={1}
                          onSave={(quantity) => onSetQuantity(item, quantity)}
                        />
                      ) : (
                        item.quantity
                      )}
                    </TableCell>
                    <TableCell className="text-end">{item.quantity_box}</TableCell>
                    <TableCell className="text-end">
                      {editable ? (
                        <EditableNumber
                          value={item.unit_price}
                          display={item.unit_price != null ? formatMAD(item.unit_price) : ""}
                          label={t("orders.changePrice")}
                          min={0}
                          step={0.01}
                          placeholder={t("orders.currency")}
                          onSave={(price) => onSetPrice(item, price)}
                        />
                      ) : item.unit_price != null ? (
                        formatMAD(item.unit_price)
                      ) : (
                        <span className="text-muted-foreground">{t("orders.toConfirm")}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-end whitespace-nowrap">
                      {item.unit_price != null ? formatMAD(item.unit_price * item.quantity) : "—"}
                    </TableCell>
                    {editable && (
                      <TableCell className="text-end">
                        {/* The title is on a wrapper because a disabled button shows no tooltip. */}
                        <span title={t(onlyOneItem ? "orders.lastItem" : "orders.removeItem")}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            aria-label={t("orders.removeItem")}
                            disabled={onlyOneItem || savingItemId === item.id}
                            onClick={() => saveItem(item, () => onRemoveItem(item))}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </span>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
              <TableRow>
                <TableCell colSpan={5} className="text-end font-semibold">
                  {t("orders.orderTotal")}
                </TableCell>
                <TableCell className="text-end font-semibold whitespace-nowrap">
                  {order.total != null ? formatMAD(order.total) : t("orders.toConfirm")}
                </TableCell>
                {editable && <TableCell />}
              </TableRow>
            </TableBody>
          </Table>
        </div>

        {editable && (
          <AddOrderItem key={order.id} products={products} onAdd={(item) => onAddItem(order, item)} />
        )}

        {editable && missingPrices && (
          <p className="text-sm text-muted-foreground">
            {t("orders.missingPricesNote")}
          </p>
        )}

        <OrderNotifications key={`notifications-${order.id}`} orderId={order.id} refreshKey={order.updated_at} />

        <DialogFooter>
          {order.status === "cancelled" && (
            <Button variant="outline" onClick={() => onRestore(order)}>
              <RotateCcw className="h-4 w-4 me-2" />
              {t("orders.restore")}
            </Button>
          )}
          {previous && (
            <Button variant="outline" onClick={() => onRevert(order)}>
              <Undo2 className="h-4 w-4 me-2 rtl:-scale-x-100" />
              {t("orders.revert", { status: t(`orders.statuses.${previous}`).toLowerCase() })}
            </Button>
          )}
          {canCancel(order.status) && (
            <Button variant="outline" className="text-destructive" onClick={() => onSetStatus(order, "cancelled")}>
              <XCircle className="h-4 w-4 me-2" />
              {t("orders.actions.cancelled")}
            </Button>
          )}
          {next && (
            <Button
              onClick={() => onSetStatus(order, next)}
              disabled={next === "confirmed" && missingPrices}
            >
              <ArrowRight className="h-4 w-4 me-2 rtl:rotate-180" />
              {t(`orders.actions.${next}`)}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
