import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrdersTable } from "@/components/orders/OrdersTable";
import { OrderDialog } from "@/components/orders/OrderDialog";
import { ListPagination } from "@/components/ListPagination";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { usePagination } from "@/hooks/usePagination";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import {
  ORDER_STATUSES,
  type NewOrderItem,
  type OrderItem,
  type OrderProduct,
  type OrderStatus,
  type OrderWithItems,
  canEditItems,
  previousStatus,
} from "@/lib/orders";
import { normalizeColors } from "@/lib/colors";

const ORDERS_PER_PAGE = 10;
const REFRESH_INTERVAL_MS = 30_000;
const NEW_ORDER_TOAST_MS = 15_000;

type StatusFilter = OrderStatus | "all";

const matchesSearch = (order: OrderWithItems, query: string) => {
  const q = query.trim().toLowerCase().replace(/^#/, "");
  if (!q) return true;
  const digits = q.replace(/\D/g, "");
  return (
    String(order.id) === q ||
    order.customer_name.toLowerCase().includes(q) ||
    (digits.length > 0 && order.phone.replace(/\D/g, "").includes(digits))
  );
};

const Orders = () => {
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  // Kept as an id so the dialog shows the refreshed order after each change.
  const [viewingOrderId, setViewingOrderId] = useState<number | null>(null);
  const [products, setProducts] = useState<OrderProduct[]>([]);
  const { toast } = useToast();
  const { t } = useTranslation();

  // Numbers the requests, so a slow response can't replace a newer one.
  const lastRequest = useRef(0);
  const lastApplied = useRef(0);
  // Highest order id seen so far; null until the first load.
  const newestOrderId = useRef<number | null>(null);

  const announceNewOrders = (fetched: OrderWithItems[]) => {
    const newest = newestOrderId.current;
    newestOrderId.current = Math.max(newest ?? 0, ...fetched.map((order) => order.id));
    if (newest === null) return;

    const ids = fetched.filter((order) => order.id > newest).map((order) => `#${order.id}`);
    if (ids.length === 0) return;
    toast({
      title: t("orders.newOrders", { ids: ids.join(", ") }),
      description: ids.length === 1 ? fetched.find((order) => order.id > newest)?.customer_name : undefined,
      duration: NEW_ORDER_TOAST_MS,
    });
  };

  const fetchOrders = async ({ showLoading = false, silent = false } = {}) => {
    if (showLoading) setLoading(true);
    const request = ++lastRequest.current;
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false })
      .order("id", { referencedTable: "order_items", ascending: true });

    if (error) {
      if (!silent) {
        toast({
          variant: "destructive",
          title: t("common.error"),
          description: t("orders.fetchFailed"),
        });
      }
    } else if (request > lastApplied.current) {
      lastApplied.current = request;
      setOrders(data || []);
      announceNewOrders(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchOrders({ showLoading: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Silent: when offline, the next refresh simply tries again.
  useAutoRefresh(() => fetchOrders({ silent: true }), REFRESH_INTERVAL_MS);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = { all: orders.length } as Record<StatusFilter, number>;
    for (const status of ORDER_STATUSES) counts[status] = 0;
    for (const order of orders) counts[order.status] += 1;
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          (statusFilter === "all" || order.status === statusFilter) && matchesSearch(order, searchQuery),
      ),
    [orders, statusFilter, searchQuery],
  );

  const {
    currentPage,
    totalPages,
    totalItems,
    paginatedItems,
    pageRange,
    goToPage,
    firstItemIndex,
    lastItemIndex,
  } = usePagination({
    items: filteredOrders,
    pageSize: ORDERS_PER_PAGE,
    resetKey: `${statusFilter}|${searchQuery.trim().toLowerCase()}`,
  });

  const viewingOrder = orders.find((order) => order.id === viewingOrderId) ?? null;
  const editingItems = dialogOpen && viewingOrder !== null && canEditItems(viewingOrder.status);

  // The catalog is only needed to edit items; reload it each time so the
  // prices and colors on offer are current.
  useEffect(() => {
    if (!editingItems) return;
    const fetchProducts = async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, code, title_en, title_ar, title_fr, price, colors, primary_image_url, images")
        .order("id", { ascending: true });

      if (error) {
        toast({
          variant: "destructive",
          title: t("common.error"),
          description: t("products.fetchFailed"),
        });
        return;
      }
      setProducts(
        data.map(({ primary_image_url, images, colors, ...product }) => ({
          ...product,
          image_url: primary_image_url ?? images?.[0] ?? null,
          colors: normalizeColors(colors),
        })),
      );
    };
    fetchProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingItems]);

  const handleView = (order: OrderWithItems) => {
    setViewingOrderId(order.id);
    setDialogOpen(true);
  };

  const handleSetStatus = async (order: OrderWithItems, status: OrderStatus) => {
    if (status === "cancelled" && !confirm(t("orders.confirmCancel", { id: order.id, name: order.customer_name }))) return;

    const { error } = await supabase.rpc("admin_set_order_status", {
      p_order_id: order.id,
      p_status: status,
    });

    if (error) {
      toast({
        variant: "destructive",
        title: t("common.error"),
        description: error.message,
      });
    } else {
      toast({
        title: t("common.success"),
        description: t("orders.statusUpdated", { id: order.id, status: t(`orders.statuses.${status}`).toLowerCase() }),
      });
      fetchOrders();
    }
  };

  const handleRestore = async (order: OrderWithItems) => {
    if (!confirm(t("orders.confirmRestore", { id: order.id, name: order.customer_name }))) return;

    const { data: restored, error } = await supabase.rpc("admin_restore_order", { p_order_id: order.id });

    if (error) {
      toast({
        variant: "destructive",
        title: t("common.error"),
        description: error.message,
      });
    } else {
      toast({
        title: t("common.success"),
        description: t("orders.statusUpdated", { id: order.id, status: t(`orders.statuses.${restored}`).toLowerCase() }),
      });
      fetchOrders();
    }
  };

  const handleRevert = async (order: OrderWithItems) => {
    const previous = previousStatus(order.status);
    if (!previous) return;
    const status = t(`orders.statuses.${previous}`).toLowerCase();
    if (!confirm(t("orders.confirmRevert", { id: order.id, name: order.customer_name, status }))) return;

    const { error } = await supabase.rpc("admin_revert_order_status", {
      p_order_id: order.id,
      p_from: order.status,
    });

    if (error) {
      toast({
        variant: "destructive",
        title: t("common.error"),
        description: error.message,
      });
    } else {
      toast({
        title: t("common.success"),
        description: t("orders.statusUpdated", { id: order.id, status }),
      });
    }
    // Also after an error: the order may have been moved by someone else.
    fetchOrders();
  };

  // Shared ending of every item edit: report the result and refresh the order.
  const finishItemChange = async (error: { message: string } | null, description: string) => {
    if (error) {
      toast({
        variant: "destructive",
        title: t("common.error"),
        description: error.message,
      });
      return false;
    }
    toast({ title: t("common.success"), description });
    await fetchOrders();
    return true;
  };

  const handleSetPrice = async (item: OrderItem, price: number) => {
    const { error } = await supabase.rpc("admin_set_order_item_price", {
      p_item_id: item.id,
      p_price: price,
    });
    return finishItemChange(error, t("orders.priceUpdated", { code: item.product_code }));
  };

  const handleSetQuantity = async (item: OrderItem, quantity: number) => {
    const { error } = await supabase.rpc("admin_set_order_item_quantity", {
      p_item_id: item.id,
      p_quantity: quantity,
    });
    return finishItemChange(error, t("orders.quantityUpdated", { code: item.product_code }));
  };

  const handleSetColor = async (item: OrderItem, color: string) => {
    const { error } = await supabase.rpc("admin_set_order_item_color", {
      p_item_id: item.id,
      p_color: color,
    });
    return finishItemChange(error, t("orders.colorUpdated", { code: item.product_code }));
  };

  const handleAddItem = async (order: OrderWithItems, { product, quantity, color }: NewOrderItem) => {
    const { error } = await supabase.rpc("admin_add_order_item", {
      p_order_id: order.id,
      p_product_id: product.id,
      p_quantity: quantity,
      p_color: color ?? undefined,
    });
    return finishItemChange(error, t("orders.itemAdded", { code: product.code }));
  };

  const handleRemoveItem = async (item: OrderItem) => {
    if (!confirm(t("orders.confirmRemoveItem", { code: item.product_code }))) return false;

    const { error } = await supabase.rpc("admin_remove_order_item", { p_item_id: item.id });
    return finishItemChange(error, t("orders.itemRemoved", { code: item.product_code }));
  };

  const query = searchQuery.trim();
  const filterLabel = statusFilter === "all" ? "" : t(`orders.statuses.${statusFilter}`).toLowerCase();
  const emptyMessage = searchQuery
    ? filterLabel
      ? t("orders.noMatchInStatus", { status: filterLabel, query })
      : t("orders.noMatch", { query })
    : filterLabel
      ? t("orders.noneInStatus", { status: filterLabel })
      : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">{t("orders.title")}</h2>
        <p className="text-muted-foreground">
          {t("orders.subtitle")}
        </p>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="all">{t("orders.all", { count: statusCounts.all })}</TabsTrigger>
            {ORDER_STATUSES.map((status) => (
              <TabsTrigger key={status} value={status}>
                {t("orders.statusTab", { status: t(`orders.statuses.${status}`), count: statusCounts[status] })}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder={t("orders.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="ps-9 pe-9"
            aria-label={t("orders.searchLabel")}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={t("common.clearSearch")}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <OrdersTable
        orders={paginatedItems}
        loading={loading}
        onView={handleView}
        onSetStatus={handleSetStatus}
        onRestore={handleRestore}
        onRevert={handleRevert}
        emptyMessage={emptyMessage}
      />

      {!loading && (
        <ListPagination
          itemLabel={t("orders.itemLabel")}
          currentPage={currentPage}
          totalPages={totalPages}
          pageRange={pageRange}
          firstItemIndex={firstItemIndex}
          lastItemIndex={lastItemIndex}
          totalItems={totalItems}
          onPageChange={goToPage}
        />
      )}

      <OrderDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        order={viewingOrder}
        onSetStatus={handleSetStatus}
        onRestore={handleRestore}
        onRevert={handleRevert}
        products={products}
        onSetPrice={handleSetPrice}
        onSetQuantity={handleSetQuantity}
        onSetColor={handleSetColor}
        onAddItem={handleAddItem}
        onRemoveItem={handleRemoveItem}
      />
    </div>
  );
};

export default Orders;
