import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ColorSelect } from "@/components/orders/ColorSelect";
import { type NewOrderItem, type OrderProduct, MAX_BOXES, formatMAD } from "@/lib/orders";
import { filterProductsBySearch } from "@/lib/productSearch";
import { localizedField } from "@/lib/localized";
import { useTranslation } from "react-i18next";
import { useLanguage } from "@/i18n";

const MAX_RESULTS = 50;

interface AddOrderItemProps {
  products: OrderProduct[];
  /** Resolves to whether the item was added. */
  onAdd: (item: NewOrderItem) => Promise<boolean>;
}

/** "Add product" button that opens a product search, then color and boxes. */
export function AddOrderItem({ products, onAdd }: AddOrderItemProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState<OrderProduct | null>(null);
  const [color, setColor] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [saving, setSaving] = useState(false);

  const results = useMemo(
    () => filterProductsBySearch(products, query).slice(0, MAX_RESULTS),
    [products, query],
  );

  const reset = () => {
    setOpen(false);
    setQuery("");
    setProduct(null);
  };

  const choose = (chosen: OrderProduct) => {
    setProduct(chosen);
    setColor(chosen.colors.length === 1 ? chosen.colors[0].value : "");
    setQuantity("1");
  };

  const submit = async () => {
    if (!product) return;
    setSaving(true);
    const ok = await onAdd({ product, quantity: Number(quantity), color: color || null });
    setSaving(false);
    if (ok) reset();
  };

  if (!open) {
    return (
      <Button
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={products.length === 0}
        onClick={() => setOpen(true)}
      >
        <Plus className="h-4 w-4 me-2" />
        {t("orders.addItem")}
      </Button>
    );
  }

  if (!product) {
    return (
      <div className="space-y-2">
        <Command shouldFilter={false} className="h-auto border rounded-lg">
          <CommandInput
            autoFocus
            placeholder={t("orders.searchProducts")}
            value={query}
            onValueChange={setQuery}
          />
          <CommandList className="max-h-60">
            <CommandEmpty>{t("orders.noProductsFound")}</CommandEmpty>
            {results.map((p) => (
              <CommandItem key={p.id} value={String(p.id)} onSelect={() => choose(p)} className="gap-3">
                {p.image_url && <img src={p.image_url} alt="" className="h-8 w-8 rounded object-cover" />}
                <span className="flex-1">
                  {localizedField(p, "title", lang)}
                  <span className="block text-xs opacity-70">
                    <bdi dir="ltr">{p.code}</bdi>
                  </span>
                </span>
                <span className="whitespace-nowrap">
                  {p.price != null ? formatMAD(p.price) : t("orders.toConfirm")}
                </span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
        <Button variant="ghost" size="sm" onClick={reset}>
          {t("common.cancel")}
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-wrap items-center gap-3 border rounded-lg p-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {product.image_url && <img src={product.image_url} alt="" className="h-10 w-10 rounded object-cover" />}
      <div className="min-w-40 flex-1">
        <p className="font-medium">{localizedField(product, "title", lang)}</p>
        <p className="text-xs text-muted-foreground">
          <bdi dir="ltr">{product.code}</bdi>
        </p>
      </div>
      {product.colors.length > 0 && <ColorSelect colors={product.colors} value={color} onChange={setColor} />}
      <label className="flex items-center gap-2">
        {t("orders.boxes")}
        <Input
          type="number"
          required
          min={1}
          max={MAX_BOXES}
          step={1}
          className="h-8 w-24"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </label>
      <Button type="submit" size="sm" disabled={saving || (product.colors.length > 0 && !color)}>
        {t("common.add")}
      </Button>
      <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={reset}>
        {t("common.cancel")}
      </Button>
    </form>
  );
}
