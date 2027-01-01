import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

interface WebsitePricesCardProps {
  /** Only the super admin can switch it. */
  canManage: boolean;
}

/** Shows or hides all prices on the website. Saved as soon as it is switched. */
const WebsitePricesCard = ({ canManage }: WebsitePricesCardProps) => {
  const { toast } = useToast();
  const { t } = useTranslation();
  // null until loaded; the switch stays disabled so it can't save a guess.
  const [showPrices, setShowPrices] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchSetting = async () => {
      const { data, error } = await supabase.from("website_settings").select("show_prices").single();
      if (error) {
        toast({ variant: "destructive", title: t("common.error"), description: t("settings.fetchFailed") });
        return;
      }
      setShowPrices(data.show_prices);
    };
    fetchSetting();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = async (checked: boolean) => {
    setShowPrices(checked);
    setSaving(true);
    // .single() turns "no row updated" (not the super admin any more) into an error.
    const { error } = await supabase
      .from("website_settings")
      .update({ show_prices: checked })
      .eq("id", true)
      .select("show_prices")
      .single();
    setSaving(false);

    if (error) {
      setShowPrices(!checked);
      toast({ variant: "destructive", title: t("common.error"), description: error.message });
      return;
    }
    toast({
      title: t("common.success"),
      description: checked ? t("settings.pricesShown") : t("settings.pricesHidden"),
    });
  };

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle className="text-xl">{t("settings.website")}</CardTitle>
        <CardDescription>{t("settings.websiteDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="show_prices">{t("settings.showPrices")}</Label>
          <Switch
            id="show_prices"
            checked={showPrices ?? false}
            onCheckedChange={handleChange}
            disabled={!canManage || showPrices === null || saving}
            aria-describedby="show_prices_hint"
          />
        </div>
        <p id="show_prices_hint" className="text-sm text-muted-foreground">
          {t("settings.showPricesHint")}
        </p>
      </CardContent>
    </Card>
  );
};

export default WebsitePricesCard;
