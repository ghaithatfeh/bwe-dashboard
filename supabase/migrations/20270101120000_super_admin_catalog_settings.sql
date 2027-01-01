-- Only the super admin may change categories, products (with their images)
-- and settings. Other admins can still view them, and manage orders and
-- customers as before.

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------

DROP POLICY "Admins can insert categories" ON public.categories;
DROP POLICY "Admins can update categories" ON public.categories;
DROP POLICY "Admins can delete categories" ON public.categories;

CREATE POLICY "Super admin can insert categories" ON public.categories
FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY "Super admin can update categories" ON public.categories
FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY "Super admin can delete categories" ON public.categories
FOR DELETE TO authenticated USING (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- Products and their images
-- ---------------------------------------------------------------------------

DROP POLICY "Admins can insert products" ON public.products;
DROP POLICY "Admins can update products" ON public.products;
DROP POLICY "Admins can delete products" ON public.products;

CREATE POLICY "Super admin can insert products" ON public.products
FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY "Super admin can update products" ON public.products
FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY "Super admin can delete products" ON public.products
FOR DELETE TO authenticated USING (public.is_super_admin());

DROP POLICY "Admins can upload product images" ON storage.objects;
DROP POLICY "Admins can update product images" ON storage.objects;
DROP POLICY "Admins can delete product images" ON storage.objects;

CREATE POLICY "Super admin can upload product images" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'product-images' AND public.is_super_admin());
CREATE POLICY "Super admin can update product images" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'product-images' AND public.is_super_admin());
CREATE POLICY "Super admin can delete product images" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'product-images' AND public.is_super_admin());

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------

DROP POLICY "Admins can update notification settings" ON public.notification_settings;
CREATE POLICY "Super admin can update notification settings"
ON public.notification_settings FOR UPDATE TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

DROP POLICY "Admins can update website settings" ON public.website_settings;
CREATE POLICY "Super admin can update website settings"
ON public.website_settings FOR UPDATE TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());
