-- Orders use the name on the customer's profile. place_order() no longer
-- takes p_customer_name: the checkout form doesn't ask for it.

DROP FUNCTION public.place_order(jsonb, text, text, text);

CREATE FUNCTION public.place_order(
  p_items jsonb,
  p_address text,
  p_notes text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  v_customer_name text;
  v_phone text;
  v_address text := btrim(COALESCE(p_address, ''));
  v_notes text := NULLIF(btrim(COALESCE(p_notes, '')), '');
  new_order_id bigint;
  item jsonb;
  qty numeric;
  chosen_color jsonb;
  p public.products%ROWTYPE;
  lines jsonb := '[]'::jsonb;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to place an order' USING ERRCODE = '42501';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'The cart is empty';
  END IF;
  IF jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'Too many items in one order';
  END IF;
  IF v_address = '' THEN
    RAISE EXCEPTION 'Address is required';
  END IF;

  -- The order always gets the name on the customer's profile.
  SELECT NULLIF(btrim(first_name || ' ' || last_name), '') INTO v_customer_name
  FROM public.profiles
  WHERE id = uid;
  IF v_customer_name IS NULL THEN
    RAISE EXCEPTION 'Your profile has no name';
  END IF;

  -- The order always gets the account's verified phone, never one sent by
  -- the client. auth.users stores it without the "+"; orders keep E.164.
  SELECT '+' || ltrim(phone, '+') INTO v_phone
  FROM auth.users
  WHERE id = uid AND COALESCE(phone, '') <> '';
  IF v_phone IS NULL THEN
    RAISE EXCEPTION 'Your account has no phone number';
  END IF;

  -- Validate every line and copy the catalog data before inserting anything,
  -- so a rejected checkout does not use up an order number.
  FOR item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    IF jsonb_typeof(item->'product_id') IS DISTINCT FROM 'number'
       OR jsonb_typeof(item->'quantity') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'Invalid cart item';
    END IF;
    qty := (item->>'quantity')::numeric;
    IF qty <> trunc(qty) OR qty < 1 OR qty > 10000 THEN
      RAISE EXCEPTION 'Invalid quantity';
    END IF;

    SELECT * INTO p FROM public.products WHERE id = (item->>'product_id')::bigint;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % is no longer available', item->>'product_id';
    END IF;

    chosen_color := NULL;
    IF jsonb_array_length(COALESCE(p.colors, '[]'::jsonb)) > 0 THEN
      SELECT c INTO chosen_color
      FROM jsonb_array_elements(p.colors) c
      WHERE c->>'value' = item->>'color'
      LIMIT 1;
      IF chosen_color IS NULL THEN
        RAISE EXCEPTION 'Please choose a valid color for product %', p.code;
      END IF;
    END IF;

    lines := lines || jsonb_build_object(
      'product_id', p.id,
      'product_code', p.code,
      'title_en', p.title_en,
      'title_ar', p.title_ar,
      'title_fr', p.title_fr,
      'image_url', COALESCE(p.primary_image_url, p.images[1]),
      'color', chosen_color,
      'quantity_box', p.quantity_box,
      'quantity', qty,
      'unit_price', p.price
    );
  END LOOP;

  INSERT INTO public.orders (user_id, customer_name, phone, address, notes)
  VALUES (uid, v_customer_name, v_phone, v_address, v_notes)
  RETURNING id INTO new_order_id;

  INSERT INTO public.order_items (
    order_id, product_id, product_code, title_en, title_ar, title_fr,
    image_url, color, quantity_box, quantity, unit_price
  )
  SELECT
    new_order_id, l.product_id, l.product_code, l.title_en, l.title_ar, l.title_fr,
    l.image_url, NULLIF(l.color, 'null'::jsonb), l.quantity_box, l.quantity, l.unit_price
  FROM jsonb_to_recordset(lines) AS l(
    product_id bigint, product_code text, title_en text, title_ar text, title_fr text,
    image_url text, color jsonb, quantity_box integer, quantity integer, unit_price numeric
  );

  PERFORM public.recalculate_order_total(new_order_id);
  RETURN new_order_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.place_order(jsonb, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_order(jsonb, text, text) TO authenticated;
