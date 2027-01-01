import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import WebsitePricesCard from "@/components/settings/WebsitePricesCard";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDashboard } from "@/hooks/useDashboard";
import { useToast } from "@/hooks/use-toast";
import { parseInternationalPhone } from "@/lib/phone";

const Settings = () => {
  const { toast } = useToast();
  const { t } = useTranslation();
  const { isSuperAdmin: canManage } = useDashboard();
  const [ownerPhone, setOwnerPhone] = useState("");
  // The form stays disabled until loaded, so a failed load can't be saved as empty.
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      const { data, error } = await supabase.from("notification_settings").select("owner_phone").single();
      if (error) {
        toast({ variant: "destructive", title: t("common.error"), description: t("settings.fetchFailed") });
        return;
      }
      setOwnerPhone(data.owner_phone ?? "");
      setLoaded(true);
    };
    fetchSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const phone = ownerPhone.trim() ? parseInternationalPhone(ownerPhone) : null;
    if (ownerPhone.trim() && !phone) {
      setInvalid(true);
      return;
    }

    setSaving(true);
    // .single() turns "no row updated" (not the super admin any more) into an error.
    const { error } = await supabase
      .from("notification_settings")
      .update({ owner_phone: phone })
      .eq("id", true)
      .select("owner_phone")
      .single();
    setSaving(false);

    if (error) {
      toast({ variant: "destructive", title: t("common.error"), description: error.message });
      return;
    }
    setOwnerPhone(phone ?? "");
    toast({ title: t("common.success"), description: phone ? t("settings.saved") : t("settings.savedOff") });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">{t("settings.title")}</h2>
        <p className="text-muted-foreground">
          {canManage ? t("settings.subtitle") : t("settings.subtitleReadOnly")}
        </p>
      </div>

      <WebsitePricesCard canManage={canManage} />

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="text-xl">{t("settings.whatsapp")}</CardTitle>
          <CardDescription>{t("settings.whatsappDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="owner_phone">{t("settings.ownerPhone")}</Label>
              <Input
                id="owner_phone"
                type="tel"
                dir="ltr"
                className="rtl:text-right"
                placeholder="+212612345678"
                value={ownerPhone}
                onChange={(e) => {
                  setOwnerPhone(e.target.value);
                  setInvalid(false);
                }}
                disabled={!canManage || !loaded || saving}
                aria-invalid={invalid}
                aria-describedby="owner_phone_hint"
              />
              <p
                id="owner_phone_hint"
                role={invalid ? "alert" : undefined}
                className={invalid ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
              >
                {invalid ? t("settings.invalidPhone") : t("settings.ownerPhoneHint")}
              </p>
            </div>
            {canManage && (
              <Button type="submit" disabled={!loaded || saving}>
                {saving ? t("common.saving") : t("common.save")}
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Settings;
