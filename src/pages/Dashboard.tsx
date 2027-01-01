import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { Outlet } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { KeyRound, LogOut } from "lucide-react";
import { isAdmin, isSuperAdmin } from "@/lib/admin";
import type { DashboardContext } from "@/hooks/useDashboard";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { PasswordDialog } from "@/components/admins/PasswordDialog";

const Dashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [superAdmin, setSuperAdmin] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        navigate("/auth");
      } else if (await isAdmin()) {
        setSuperAdmin(await isSuperAdmin());
        setLoading(false);
      } else {
        // The sign-out triggers the redirect to /auth below.
        await supabase.auth.signOut({ scope: "local" });
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast({
      title: t("nav.signedOut"),
      description: t("nav.signedOutDesc"),
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>{t("common.loading")}</p>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <DashboardSidebar />
        <div className="flex-1 flex flex-col">
          <header className="h-16 border-b bg-card flex items-center justify-between px-6">
            <SidebarTrigger className="rtl:rotate-180" />
            <h1 className="text-xl font-semibold">{t("common.appName")}</h1>
            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <Button variant="outline" size="sm" onClick={() => setPasswordOpen(true)}>
                <KeyRound className="h-4 w-4 sm:me-2" />
                <span className="hidden sm:inline">{t("password.changeOwn")}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleSignOut}>
                <LogOut className="h-4 w-4 me-2 rtl:rotate-180" />
                {t("nav.signOut")}
              </Button>
            </div>
          </header>
          <main className="flex-1 p-6">
            <Outlet context={{ isSuperAdmin: superAdmin } satisfies DashboardContext} />
          </main>
        </div>
      </div>
      <PasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </SidebarProvider>
  );
};

export default Dashboard;
