-- WhatsApp notifications about orders, to the customer and the shop owner.
--
-- * A trigger on orders queues messages in order_notifications.
-- * Every minute pg_cron calls the `order-notifications` Edge Function when
--   something is due. It claims the due messages, sends them through Twilio
--   and records the result.
--
-- Who gets what:
--   customer: order received, confirmed, delivering, cancelled
--   owner:    order received, and every status change with the admin's name
--
-- Nothing is sent until the function is deployed and both Vault secrets
-- exist. See supabase/functions/order-notifications/README.md.

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- ---------------------------------------------------------------------------
-- Settings: one row, edited from the dashboard
-- ---------------------------------------------------------------------------

CREATE TABLE public.notification_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- E.164. NULL turns the owner's messages off.
  owner_phone text CHECK (owner_phone IS NULL OR owner_phone ~ '^\+[1-9][0-9]{7,14}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.notification_settings DEFAULT VALUES;

CREATE TRIGGER update_notification_settings_updated_at
BEFORE UPDATE ON public.notification_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_settings FROM anon, authenticated;
GRANT SELECT, UPDATE (owner_phone) ON public.notification_settings TO authenticated;

-- To limit this to the super admin, use public.is_super_admin() in both.
CREATE POLICY "Admins can view notification settings"
ON public.notification_settings FOR SELECT TO authenticated
USING (public.is_admin());

CREATE POLICY "Admins can update notification settings"
ON public.notification_settings FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- The customer's language, taken from the website at checkout
-- ---------------------------------------------------------------------------

ALTER TABLE public.orders ADD COLUMN locale text NOT NULL DEFAULT 'ar'
  CHECK (locale IN ('en', 'fr', 'ar'));

-- Same as before, plus p_locale. It is optional, so the website keeps
-- working until its new version is live.
DROP FUNCTION public.place_order(jsonb, text, text);

CREATE FUNCTION public.place_order(
  p_items jsonb,
  p_address text,
  p_notes text DEFAULT NULL,
  p_locale text DEFAULT NULL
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
  -- Only decides the language of messages, so an unknown one is not an error.
  v_locale text := CASE WHEN p_locale IN ('en', 'fr', 'ar') THEN p_locale ELSE 'ar' END;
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

  INSERT INTO public.orders (user_id, customer_name, phone, address, notes, locale)
  VALUES (uid, v_customer_name, v_phone, v_address, v_notes, v_locale)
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

REVOKE EXECUTE ON FUNCTION public.place_order(jsonb, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_order(jsonb, text, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Queue and log
-- ---------------------------------------------------------------------------

CREATE TABLE public.order_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  recipient text NOT NULL CHECK (recipient IN ('customer', 'owner')),
  -- What it is about: a new order (placed), or a change to this status.
  order_status public.order_status NOT NULL,
  placed boolean NOT NULL,
  phone text NOT NULL,
  -- Admin who changed the status.
  actor_name text,
  -- pending -> sending -> sent -> delivered, or failed. "sent" means Twilio
  -- accepted it. skipped: the order moved back before the message went out.
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'sending', 'sent', 'delivered', 'failed', 'skipped')),
  send_after timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  provider_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_notifications_order_id ON public.order_notifications (order_id);
CREATE INDEX idx_order_notifications_due ON public.order_notifications (send_after)
  WHERE state IN ('pending', 'sending');

CREATE TRIGGER update_order_notifications_updated_at
BEFORE UPDATE ON public.order_notifications
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.order_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_notifications FROM anon, authenticated;
GRANT SELECT ON public.order_notifications TO authenticated;

CREATE POLICY "Admins can view order notifications"
ON public.order_notifications FOR SELECT TO authenticated
USING (public.is_admin());

CREATE FUNCTION public.queue_order_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  is_new_order boolean := TG_OP = 'INSERT';
  v_owner_phone text;
  v_actor_name text;
BEGIN
  SELECT owner_phone INTO v_owner_phone FROM public.notification_settings;

  IF NOT is_new_order THEN
    SELECT COALESCE(NULLIF(btrim(p.first_name || ' ' || p.last_name), ''), u.email)
    INTO v_actor_name
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    WHERE u.id = (SELECT auth.uid());
  END IF;

  IF v_owner_phone IS NOT NULL THEN
    INSERT INTO public.order_notifications (order_id, recipient, order_status, placed, phone, actor_name)
    VALUES (NEW.id, 'owner', NEW.status, is_new_order, v_owner_phone, v_actor_name);
  END IF;

  IF is_new_order THEN
    INSERT INTO public.order_notifications (order_id, recipient, order_status, placed, phone)
    VALUES (NEW.id, 'customer', NEW.status, true, NEW.phone);
  ELSIF NEW.status = 'cancelled'
     OR (NEW.status IN ('confirmed', 'delivering') AND NEW.status > OLD.status) THEN
    -- Replaces a waiting message about the same status, so undoing and
    -- redoing a step sends one message.
    DELETE FROM public.order_notifications
    WHERE order_id = NEW.id AND recipient = 'customer' AND NOT placed
      AND order_status = NEW.status AND state = 'pending';
    -- The delay leaves time to undo a wrong click before the customer hears of it.
    INSERT INTO public.order_notifications (order_id, recipient, order_status, placed, phone, send_after)
    VALUES (NEW.id, 'customer', NEW.status, false, NEW.phone, now() + interval '2 minutes');
  END IF;

  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- A notification problem must never block an order.
  RAISE WARNING 'Could not queue notifications for order %: %', NEW.id, SQLERRM;
  RETURN NULL;
END;
$$;

CREATE TRIGGER queue_new_order_notifications
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.queue_order_notifications();

CREATE TRIGGER queue_order_status_notifications
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.queue_order_notifications();

-- ---------------------------------------------------------------------------
-- For the Edge Function (service role only)
-- ---------------------------------------------------------------------------

-- Takes the messages that are due, with everything needed to write them.
CREATE FUNCTION public.claim_order_notifications(p_limit integer DEFAULT 20)
RETURNS TABLE (
  id bigint,
  order_id bigint,
  recipient text,
  order_status public.order_status,
  placed boolean,
  phone text,
  actor_name text,
  locale text,
  customer_name text,
  total numeric,
  boxes bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
BEGIN
  -- Old news is worse than none, e.g. after an outage or before the setup
  -- was finished.
  UPDATE public.order_notifications n
  SET state = 'failed', error = COALESCE(n.error, 'Not sent in time')
  WHERE n.state IN ('pending', 'sending') AND n.created_at < now() - interval '6 hours';

  -- The order was moved back or cancelled while the message was waiting.
  UPDATE public.order_notifications n
  SET state = 'skipped'
  FROM public.orders o
  WHERE o.id = n.order_id
    AND n.state = 'pending' AND n.send_after <= now()
    AND n.recipient = 'customer' AND NOT n.placed
    AND NOT CASE
      WHEN n.order_status = 'cancelled' THEN o.status = 'cancelled'
      ELSE o.status <> 'cancelled' AND o.status >= n.order_status
    END;

  RETURN QUERY
  WITH due AS (
    SELECT n.id
    FROM public.order_notifications n
    WHERE n.attempts < 5
      AND (
        (n.state = 'pending' AND n.send_after <= now())
        -- The function stopped before reporting back.
        OR (n.state = 'sending' AND n.claimed_at < now() - interval '10 minutes')
      )
    ORDER BY n.id
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.order_notifications n
    SET state = 'sending', attempts = n.attempts + 1, claimed_at = now()
    FROM due
    WHERE n.id = due.id
    RETURNING n.*
  )
  SELECT
    c.id, c.order_id, c.recipient, c.order_status, c.placed, c.phone, c.actor_name,
    o.locale, o.customer_name, o.total,
    (SELECT COALESCE(sum(i.quantity), 0) FROM public.order_items i WHERE i.order_id = o.id)
  FROM claimed c
  JOIN public.orders o ON o.id = c.order_id
  ORDER BY c.id;
END;
$$;

-- Result of one send. Without a provider id it failed: it is tried again
-- later if p_retry, up to 5 times.
CREATE FUNCTION public.finish_order_notification(
  p_id bigint,
  p_provider_id text DEFAULT NULL,
  p_error text DEFAULT NULL,
  p_retry boolean DEFAULT false
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.order_notifications
  SET state = CASE
        WHEN p_provider_id IS NOT NULL THEN 'sent'
        WHEN p_retry AND attempts < 5 THEN 'pending'
        ELSE 'failed'
      END,
      provider_id = p_provider_id,
      error = p_error,
      send_after = now() + attempts * attempts * interval '1 minute'
  WHERE id = p_id AND state = 'sending';
$$;

-- Delivery report from Twilio. It can arrive before finish_order_notification().
CREATE FUNCTION public.report_order_notification(
  p_id bigint,
  p_provider_id text,
  p_delivered boolean,
  p_error text DEFAULT NULL
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.order_notifications
  SET state = CASE WHEN p_delivered THEN 'delivered' ELSE 'failed' END,
      provider_id = p_provider_id,
      error = p_error
  WHERE id = p_id
    AND state IN ('sending', 'sent')
    AND (provider_id IS NULL OR provider_id = p_provider_id);
$$;

-- ---------------------------------------------------------------------------
-- Schedule
-- ---------------------------------------------------------------------------

-- Calls the Edge Function, only when there is something to do.
CREATE FUNCTION public.dispatch_order_notifications()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  function_url text;
  function_secret text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.order_notifications
    WHERE (state = 'pending' AND send_after <= now())
       OR (state = 'sending' AND claimed_at < now() - interval '10 minutes')
  ) THEN
    RETURN;
  END IF;

  SELECT decrypted_secret INTO function_url
  FROM vault.decrypted_secrets WHERE name = 'order_notifications_url';
  SELECT decrypted_secret INTO function_secret
  FROM vault.decrypted_secrets WHERE name = 'order_notifications_secret';
  IF function_url IS NULL OR function_secret IS NULL THEN
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := function_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notifications-secret', function_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.queue_order_notifications() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.dispatch_order_notifications() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_order_notifications(integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finish_order_notification(bigint, text, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.report_order_notification(bigint, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_order_notifications(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_order_notification(bigint, text, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.report_order_notification(bigint, text, boolean, text) TO service_role;

SELECT cron.schedule(
  'send-order-notifications',
  '* * * * *',
  'SELECT public.dispatch_order_notifications()'
);
