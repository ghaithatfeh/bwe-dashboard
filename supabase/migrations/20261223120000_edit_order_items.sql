-- Let admins edit the items of an order while it is still new: change the
-- number of boxes or the color, add a product, or remove a line.
--
-- As with admin_set_order_item_price(), every function locks the order first,
-- so an edit cannot slip in while the order is being confirmed.

-- Locks the item's order and returns its id; fails unless the order is new.
CREATE FUNCTION public.lock_new_order_of_item(p_item_id bigint)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_order_id bigint;
BEGIN
  SELECT i.order_id INTO target_order_id
  FROM public.order_items i
  JOIN public.orders o ON o.id = i.order_id
  WHERE i.id = p_item_id AND o.status = 'new'
  FOR UPDATE OF o;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Items can only be changed while the order is new';
  END IF;
  RETURN target_order_id;
END;
$$;

CREATE FUNCTION public.admin_set_order_item_quantity(p_item_id bigint, p_quantity integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_order_id bigint;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 10000 THEN
    RAISE EXCEPTION 'Invalid quantity';
  END IF;

  target_order_id := public.lock_new_order_of_item(p_item_id);
  UPDATE public.order_items SET quantity = p_quantity WHERE id = p_item_id;
  PERFORM public.recalculate_order_total(target_order_id);
END;
$$;

-- p_color is the value of one of the product's current colors.
CREATE FUNCTION public.admin_set_order_item_color(p_item_id bigint, p_color text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_order_id bigint;
  chosen_color jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;

  target_order_id := public.lock_new_order_of_item(p_item_id);

  SELECT c INTO chosen_color
  FROM public.order_items i
  JOIN public.products p ON p.id = i.product_id
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(p.colors, '[]'::jsonb)) c
  WHERE i.id = p_item_id AND lower(btrim(c->>'value')) = lower(btrim(p_color))
  LIMIT 1;
  IF chosen_color IS NULL THEN
    RAISE EXCEPTION 'This color is not available for the product';
  END IF;

  UPDATE public.order_items SET color = chosen_color WHERE id = p_item_id;
  -- The total is unchanged; this marks the order as updated.
  PERFORM public.recalculate_order_total(target_order_id);
END;
$$;

-- Copies the price and product details from the catalog, like place_order().
CREATE FUNCTION public.admin_add_order_item(
  p_order_id bigint,
  p_product_id bigint,
  p_quantity integer,
  p_color text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_status public.order_status;
  p public.products%ROWTYPE;
  chosen_color jsonb;
  new_item_id bigint;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 10000 THEN
    RAISE EXCEPTION 'Invalid quantity';
  END IF;

  SELECT status INTO current_status FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF current_status <> 'new' THEN
    RAISE EXCEPTION 'Items can only be changed while the order is new';
  END IF;
  IF (SELECT count(*) FROM public.order_items WHERE order_id = p_order_id) >= 100 THEN
    RAISE EXCEPTION 'Too many items in one order';
  END IF;

  SELECT * INTO p FROM public.products WHERE id = p_product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product % is no longer available', p_product_id;
  END IF;

  IF jsonb_array_length(COALESCE(p.colors, '[]'::jsonb)) > 0 THEN
    SELECT c INTO chosen_color
    FROM jsonb_array_elements(p.colors) c
    WHERE lower(btrim(c->>'value')) = lower(btrim(p_color))
    LIMIT 1;
    IF chosen_color IS NULL THEN
      RAISE EXCEPTION 'Please choose a valid color for product %', p.code;
    END IF;
  END IF;

  INSERT INTO public.order_items (
    order_id, product_id, product_code, title_en, title_ar, title_fr,
    image_url, color, quantity_box, quantity, unit_price
  )
  VALUES (
    p_order_id, p.id, p.code, p.title_en, p.title_ar, p.title_fr,
    COALESCE(p.primary_image_url, p.images[1]), chosen_color, p.quantity_box, p_quantity, p.price
  )
  RETURNING id INTO new_item_id;

  PERFORM public.recalculate_order_total(p_order_id);
  RETURN new_item_id;
END;
$$;

-- An order keeps at least one item; cancel the order to drop everything.
CREATE FUNCTION public.admin_remove_order_item(p_item_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_order_id bigint;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;

  target_order_id := public.lock_new_order_of_item(p_item_id);
  IF NOT EXISTS (
    SELECT 1 FROM public.order_items WHERE order_id = target_order_id AND id <> p_item_id
  ) THEN
    RAISE EXCEPTION 'An order needs at least one item. Cancel the order instead';
  END IF;

  DELETE FROM public.order_items WHERE id = p_item_id;
  PERFORM public.recalculate_order_total(target_order_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.lock_new_order_of_item(bigint) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_order_item_quantity(bigint, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_order_item_color(bigint, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_add_order_item(bigint, bigint, integer, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_remove_order_item(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_order_item_quantity(bigint, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_order_item_color(bigint, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_order_item(bigint, bigint, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_order_item(bigint) TO authenticated;
