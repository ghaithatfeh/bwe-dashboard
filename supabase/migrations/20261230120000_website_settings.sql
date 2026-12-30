-- Settings that the public website reads, edited from the dashboard.
-- Separate from notification_settings, which only admins may read.

CREATE TABLE public.website_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- false hides product and cart prices on the website. Customers still see
  -- the prices of their own orders.
  show_prices boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.website_settings DEFAULT VALUES;

CREATE TRIGGER update_website_settings_updated_at
BEFORE UPDATE ON public.website_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.website_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.website_settings FROM anon, authenticated;
GRANT SELECT ON public.website_settings TO anon, authenticated;
GRANT UPDATE (show_prices) ON public.website_settings TO authenticated;

CREATE POLICY "Everyone can view website settings"
ON public.website_settings FOR SELECT TO anon, authenticated
USING (true);

-- To limit this to the super admin, use public.is_super_admin().
CREATE POLICY "Admins can update website settings"
ON public.website_settings FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());
