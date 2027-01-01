import { useOutletContext } from "react-router-dom";

export interface DashboardContext {
  /**
   * The super admin manages categories, products, settings and admins; other
   * admins only view them. RLS enforces this server-side.
   */
  isSuperAdmin: boolean;
}

/** What the Dashboard layout knows about the signed-in admin. */
export const useDashboard = () => useOutletContext<DashboardContext>();
