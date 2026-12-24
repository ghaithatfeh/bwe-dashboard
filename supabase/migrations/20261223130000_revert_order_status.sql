-- Let admins move an order back one step, e.g. from processing to confirmed.
-- An order that is back to new can have its items and prices edited again.
-- Cancelled orders are not part of the steps: admin_restore_order() undoes a
-- cancellation.

-- p_from is the status the admin is looking at. If the order has moved since,
-- the call fails, so a double click cannot take it back two steps.
-- Returns the new status.
CREATE FUNCTION public.admin_revert_order_status(p_order_id bigint, p_from public.order_status)
RETURNS public.order_status
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_status public.order_status;
  previous public.order_status;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;

  SELECT status INTO current_status FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF p_from IS DISTINCT FROM current_status THEN
    RAISE EXCEPTION 'The order status has changed to %. Refresh and try again', current_status;
  END IF;

  previous := CASE current_status
    WHEN 'confirmed' THEN 'new'
    WHEN 'processing' THEN 'confirmed'
    WHEN 'delivering' THEN 'processing'
    WHEN 'completed' THEN 'delivering'
  END;
  IF previous IS NULL THEN
    RAISE EXCEPTION 'A % order has no previous status', current_status;
  END IF;

  UPDATE public.orders SET status = previous WHERE id = p_order_id;
  RETURN previous;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_revert_order_status(bigint, public.order_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revert_order_status(bigint, public.order_status) TO authenticated;
