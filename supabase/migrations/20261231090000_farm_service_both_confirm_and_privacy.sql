-- Farm services: both sides confirm the finished work, and tighter rules on who sees and books what.
-- Target: shared project qfklkkzxemsbeniyugiz. Runs once or again with the same result. Deletes nothing.
--
-- Before: a booking already needed two yeses (the farmer asks or accepts, the provider answers), but
-- "work done" was the provider's word alone, and it raised his job count and opened the ratings.
-- After: one side says "done", the other says yes, and only then the job is DONE.
--   * The farmer can answer "not finished": the job stays booked and the provider sees it.
--   * When the other side does not answer for done_no_answer_days, the side that said "done" can close the job.
--   * To go back to the old way at once, without a new migration:
--       UPDATE public.system_config SET config_value = config_value || '{"done_needs_both": false}' WHERE config_key = 'farm_services_policy';
--
-- Also corrected here:
--   1. An offer for a later day than asked could not be accepted once the asked day had passed; an offer
--      whose own day had passed could still be accepted.
--   2. A provider taken off the list by the platform could still accept a direct request and receive the number.
--   3. The farmer's number and the exact place of his land stayed with the provider for ever after the job.
--   4. A person who is farmer and provider could book himself and raise his own jobs and stars.
--   5. A farmer could create and cancel requests without end (only open ones were counted).
--   6. A provider was never told that his answer was not chosen.
-- Reads the request through the session token as before; no table is opened to anon or authenticated.

ALTER TABLE public.service_requests
  ADD COLUMN IF NOT EXISTS provider_done_at   timestamptz,
  ADD COLUMN IF NOT EXISTS farmer_done_at     timestamptz,
  ADD COLUMN IF NOT EXISTS farmer_not_done_at timestamptz;
COMMENT ON COLUMN public.service_requests.provider_done_at IS 'The provider said the work is done; cleared when the farmer answers that it is not.';
COMMENT ON COLUMN public.service_requests.farmer_done_at IS 'The farmer said the work is done.';
COMMENT ON COLUMN public.service_requests.farmer_not_done_at IS 'The farmer''s last answer that the work is not finished; cleared when the provider says done again.';

-- New policy values; a value already set by hand is kept.
UPDATE public.system_config
   SET config_value = '{"done_needs_both": true, "done_no_answer_days": 3, "contact_days_after_done": 30, "max_requests_per_day": 20}'::jsonb || config_value
 WHERE config_key = 'farm_services_policy' AND jsonb_typeof(config_value) = 'object';

-- ---------------------------------------------------------------- the finish
/* One place that closes a job: stock leaves the nursery, the counts are made again, the step is written down. */
CREATE OR REPLACE FUNCTION public.farm_service_finish(p_request_id uuid, p_actor text, p_actor_id uuid, p_details jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.service_requests%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.service_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR r.status <> 'CONFIRMED' THEN RAISE EXCEPTION 'REQUEST_NOT_AVAILABLE'; END IF;
  IF r.kind = 'NURSERY' AND r.nursery_batch_id IS NOT NULL THEN
    UPDATE public.nursery_batches SET
      total_qty = total_qty - r.quantity::integer, reserved_qty = reserved_qty - r.quantity::integer, updated_at = now()
    WHERE id = r.nursery_batch_id;
  END IF;
  UPDATE public.service_requests SET status = 'DONE', done_at = now(), updated_at = now() WHERE id = r.id;
  PERFORM public.farm_service_refresh_provider_stats(r.provider_account_id);
  PERFORM public.farm_service_log(r.id, p_actor, p_actor_id, 'DONE', p_details);
END
$function$;

/* True when one side said "done" long enough ago and the other never answered. */
CREATE OR REPLACE FUNCTION public.farm_service_no_answer(p_said_at timestamptz)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT p_said_at IS NOT NULL
     AND p_said_at <= now() - make_interval(days => coalesce((public.farm_services_policy() ->> 'done_no_answer_days')::integer, 3))
$function$;

CREATE OR REPLACE FUNCTION public.provider_job_done(p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_account uuid;
  r         public.service_requests%ROWTYPE;
BEGIN
  SELECT s.account_id INTO v_account FROM public.provider_session_account() s;
  SELECT * INTO r FROM public.service_requests WHERE id = p_request_id AND provider_account_id = v_account FOR UPDATE;
  IF NOT FOUND OR r.status <> 'CONFIRMED' THEN RAISE EXCEPTION 'REQUEST_NOT_AVAILABLE'; END IF;
  IF r.agreed_date > public.farm_services_today() THEN RAISE EXCEPTION 'JOB_NOT_STARTED'; END IF;

  IF NOT coalesce((public.farm_services_policy() ->> 'done_needs_both')::boolean, true) THEN
    PERFORM public.farm_service_finish(r.id, 'PROVIDER', v_account);
  ELSIF r.farmer_done_at IS NOT NULL THEN
    -- the farmer said it first: this is the second yes
    UPDATE public.service_requests SET provider_done_at = coalesce(provider_done_at, now()), farmer_not_done_at = NULL WHERE id = r.id;
    PERFORM public.farm_service_finish(r.id, 'PROVIDER', v_account, jsonb_build_object('both', true));
  ELSIF r.provider_done_at IS NULL THEN
    UPDATE public.service_requests SET provider_done_at = now(), farmer_not_done_at = NULL, updated_at = now() WHERE id = r.id;
    PERFORM public.farm_service_log(r.id, 'PROVIDER', v_account, 'DONE_SAID');
  ELSIF public.farm_service_no_answer(r.provider_done_at) THEN
    PERFORM public.farm_service_finish(r.id, 'PROVIDER', v_account, jsonb_build_object('both', false));
  ELSE
    RAISE EXCEPTION 'DONE_WAITS_OTHER_SIDE';
  END IF;
  RETURN public.provider_requests_inbox();
END
$function$;

/* The farmer's word on a booked job: done, or not finished yet. */
CREATE OR REPLACE FUNCTION public.farm_service_work_confirm(p_request_id uuid, p_done boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid := public.farm_services_farmer();
  r        public.service_requests%ROWTYPE;
BEGIN
  IF p_done IS NULL THEN RAISE EXCEPTION 'REQUEST_INPUT_INVALID'; END IF;
  SELECT * INTO r FROM public.service_requests WHERE id = p_request_id AND farmer_id = v_farmer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
  IF r.status <> 'CONFIRMED' THEN RAISE EXCEPTION 'REQUEST_NOT_AVAILABLE'; END IF;

  IF NOT p_done THEN
    IF r.provider_done_at IS NULL THEN RAISE EXCEPTION 'REQUEST_NOT_AVAILABLE'; END IF;
    UPDATE public.service_requests SET provider_done_at = NULL, farmer_done_at = NULL, farmer_not_done_at = now(), updated_at = now() WHERE id = r.id;
    PERFORM public.farm_service_log(r.id, 'FARMER', v_farmer, 'NOT_DONE_SAID');
    RETURN public.farm_service_requests_mine();
  END IF;

  IF r.agreed_date > public.farm_services_today() THEN RAISE EXCEPTION 'JOB_NOT_STARTED'; END IF;
  IF r.provider_done_at IS NOT NULL THEN
    UPDATE public.service_requests SET farmer_done_at = coalesce(farmer_done_at, now()), farmer_not_done_at = NULL WHERE id = r.id;
    PERFORM public.farm_service_finish(r.id, 'FARMER', v_farmer, jsonb_build_object('both', true));
  ELSIF r.farmer_done_at IS NULL THEN
    UPDATE public.service_requests SET farmer_done_at = now(), farmer_not_done_at = NULL, updated_at = now() WHERE id = r.id;
    PERFORM public.farm_service_log(r.id, 'FARMER', v_farmer, 'DONE_SAID');
  ELSIF public.farm_service_no_answer(r.farmer_done_at) THEN
    PERFORM public.farm_service_finish(r.id, 'FARMER', v_farmer, jsonb_build_object('both', false));
  ELSE
    RAISE EXCEPTION 'DONE_WAITS_OTHER_SIDE';
  END IF;
  RETURN public.farm_service_requests_mine();
END
$function$;

-- ---------------------------------------------------------------- booking rules
CREATE OR REPLACE FUNCTION public.farm_service_offer_accept(p_offer_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer  uuid := public.farm_services_farmer();
  v_request uuid;
  v_status  text;
  v_day     date;
BEGIN
  SELECT r.id, r.status, o.offer_date INTO v_request, v_status, v_day
    FROM public.service_request_offers o
    JOIN public.service_requests r ON r.id = o.request_id
   WHERE o.id = p_offer_id AND r.farmer_id = v_farmer
   FOR UPDATE OF r;
  IF NOT FOUND THEN RAISE EXCEPTION 'OFFER_NOT_FOUND'; END IF;
  -- the day that counts is the day the provider offered; and he must still be on the list
  IF v_status <> 'OPEN' OR v_day < public.farm_services_today()
     OR NOT EXISTS (SELECT 1 FROM public.service_request_offers o
                      JOIN public.service_provider_profiles sp ON sp.account_id = o.account_id AND sp.listing_status = 'LISTED'
                      JOIN public.accounts a ON a.id = o.account_id AND a.status = 'ACTIVE'
                     WHERE o.id = p_offer_id AND o.status = 'PENDING') THEN
    RAISE EXCEPTION 'OFFER_NOT_AVAILABLE';
  END IF;
  PERFORM public.farm_service_confirm(v_request, p_offer_id, 'FARMER', v_farmer);
  RETURN public.farm_service_requests_mine();
END
$function$;

CREATE OR REPLACE FUNCTION public.provider_request_visible(p_request_id uuid, p_account_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.service_requests r
     WHERE r.id = p_request_id AND r.status = 'OPEN' AND r.needed_date >= public.farm_services_today()
       AND NOT EXISTS (SELECT 1 FROM public.service_request_offers o WHERE o.request_id = r.id AND o.account_id = p_account_id)
       AND EXISTS (SELECT 1 FROM public.service_provider_profiles me WHERE me.account_id = p_account_id AND me.listing_status = 'LISTED')
       AND (r.target_account_id = p_account_id
            OR (r.target_account_id IS NULL
                AND EXISTS (SELECT 1 FROM public.service_provider_profiles sp
                             WHERE sp.account_id = p_account_id AND sp.listing_status = 'LISTED' AND sp.accepts_requests)
                AND EXISTS (SELECT 1 FROM public.provider_services s
                             WHERE s.account_id = p_account_id AND s.status = 'ACTIVE' AND s.category_code = r.category_code)
                AND public.farm_service_land_distance(r.land_id, p_account_id) IS NOT NULL)))
$function$;

CREATE OR REPLACE FUNCTION public.farm_service_request_create(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer  uuid  := public.farm_services_farmer();
  v_pol     jsonb := public.farm_services_policy();
  v_today   date  := public.farm_services_today();
  v_tenant  uuid;
  v_land    uuid;
  v_date    date;
  v_qty     numeric;
  v_kind    text := p ->> 'kind';
  s         record;
  n         record;
  c         record;
  v_id      uuid;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' OR v_kind IS NULL OR v_kind NOT IN ('SERVICE', 'NURSERY') THEN
    RAISE EXCEPTION 'REQUEST_INPUT_INVALID';
  END IF;
  BEGIN
    v_land := nullif(p ->> 'land_id', '')::uuid;
    v_date := (p ->> 'needed_date')::date;
    v_qty  := (p ->> 'quantity')::numeric;
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow OR numeric_value_out_of_range THEN
    RAISE EXCEPTION 'REQUEST_INPUT_INVALID';
  END;
  IF v_qty IS NULL OR v_qty <= 0 OR v_qty > 9999999 THEN RAISE EXCEPTION 'REQUEST_QUANTITY_INVALID'; END IF;
  IF v_date IS NULL OR v_date < v_today OR v_date > v_today + (v_pol ->> 'request_horizon_days')::integer THEN
    RAISE EXCEPTION 'REQUEST_DATE_INVALID';
  END IF;
  PERFORM 1 FROM public.lands l
   WHERE l.id = v_land AND l.farmer_id = v_farmer AND coalesce(l.is_active, true) AND l.deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_LAND_INVALID'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.lands l WHERE l.id = v_land AND l.center_lat IS NOT NULL AND l.center_lon IS NOT NULL) THEN
    RAISE EXCEPTION 'REQUEST_LAND_NOT_LOCATED';
  END IF;
  SELECT c2.tenant_id INTO v_tenant FROM public.verified_session_context() c2;

  -- one farmer's requests are created one after the other, so the limit holds
  PERFORM pg_advisory_xact_lock(hashtextextended('farm_service_request:' || v_farmer::text, 0));
  IF (SELECT count(*) FROM public.service_requests r
       WHERE r.farmer_id = v_farmer AND r.status = 'OPEN' AND r.needed_date >= v_today)
     >= (v_pol ->> 'max_open_requests')::integer THEN
    RAISE EXCEPTION 'REQUEST_LIMIT_REACHED';
  END IF;
  -- cancelled ones count too, so providers are not sent one request after another
  IF (SELECT count(*) FROM public.service_requests r
       WHERE r.farmer_id = v_farmer AND r.created_at > now() - interval '1 day')
     >= coalesce((v_pol ->> 'max_requests_per_day')::integer, 20) THEN
    RAISE EXCEPTION 'REQUEST_LIMIT_REACHED';
  END IF;

  IF v_kind = 'NURSERY' THEN
    SELECT np.id, np.account_id, np.pricing_unit, np.price, np.currency, np.min_order_qty INTO n
      FROM public.nursery_products np
      JOIN public.service_provider_profiles sp ON sp.account_id = np.account_id AND sp.listing_status = 'LISTED'
     WHERE np.id = nullif(p ->> 'nursery_product_id', '')::uuid AND np.status = 'ACTIVE';
    IF NOT FOUND OR public.farm_service_land_distance(v_land, n.account_id) IS NULL THEN
      RAISE EXCEPTION 'NURSERY_STORE_NOT_FOUND';
    END IF;
    IF v_qty <> trunc(v_qty) OR v_qty < coalesce(n.min_order_qty, 1) THEN RAISE EXCEPTION 'REQUEST_QUANTITY_INVALID'; END IF;
    IF coalesce((SELECT max(b.total_qty - b.reserved_qty) FROM public.nursery_batches b
                  WHERE b.product_id = n.id AND b.status = 'ACTIVE' AND b.ready_date <= v_date), 0) < v_qty THEN
      RAISE EXCEPTION 'NURSERY_STOCK_SHORT';
    END IF;
    INSERT INTO public.service_requests (kind, farmer_id, farmer_tenant_id, land_id, family_code, target_account_id,
                                         nursery_product_id, quantity, quantity_unit, needed_date, quoted_rate, currency)
    VALUES ('NURSERY', v_farmer, v_tenant, v_land, 'NURSERY', n.account_id, n.id, v_qty, n.pricing_unit, v_date, n.price, n.currency)
    RETURNING id INTO v_id;

  ELSIF nullif(p ->> 'provider_service_id', '') IS NOT NULL THEN
    SELECT ps.id, ps.account_id, ps.category_code, ps.pricing_unit, ps.base_rate, ps.currency, sc.parent_code, sp.accepts_requests INTO s
      FROM public.provider_services ps
      JOIN public.service_categories sc ON sc.code = ps.category_code
      JOIN public.service_provider_profiles sp ON sp.account_id = ps.account_id AND sp.listing_status = 'LISTED'
     WHERE ps.id = (p ->> 'provider_service_id')::uuid AND ps.status = 'ACTIVE';
    IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_SERVICE_NOT_FOUND'; END IF;
    IF NOT s.accepts_requests THEN RAISE EXCEPTION 'PROVIDER_NOT_ACCEPTING'; END IF;
    IF public.farm_service_land_distance(v_land, s.account_id) IS NULL THEN RAISE EXCEPTION 'PROVIDER_OUT_OF_REACH'; END IF;
    INSERT INTO public.service_requests (kind, farmer_id, farmer_tenant_id, land_id, family_code, category_code, target_account_id,
                                         provider_service_id, quantity, quantity_unit, needed_date, quoted_rate, currency)
    VALUES ('SERVICE', v_farmer, v_tenant, v_land, s.parent_code, s.category_code, s.account_id, s.id, v_qty, s.pricing_unit, v_date, s.base_rate, s.currency)
    RETURNING id INTO v_id;

  ELSE
    SELECT sc.code, sc.parent_code INTO c FROM public.service_categories sc
     WHERE sc.code = p ->> 'category_code' AND sc.parent_code IS NOT NULL AND sc.is_active;
    IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_SERVICE_NOT_FOUND'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.pricing_units u WHERE u.code = p ->> 'quantity_unit' AND u.is_active AND NOT u.is_negotiable) THEN
      RAISE EXCEPTION 'REQUEST_UNIT_INVALID';
    END IF;
    INSERT INTO public.service_requests (kind, farmer_id, farmer_tenant_id, land_id, family_code, category_code,
                                         quantity, quantity_unit, needed_date)
    VALUES ('SERVICE', v_farmer, v_tenant, v_land, c.parent_code, c.code, v_qty, p ->> 'quantity_unit', v_date)
    RETURNING id INTO v_id;
  END IF;

  PERFORM public.farm_service_log(v_id, 'FARMER', v_farmer, 'CREATED');
  RETURN public.farm_service_requests_mine();
EXCEPTION WHEN invalid_text_representation THEN
  RAISE EXCEPTION 'REQUEST_INPUT_INVALID';
END
$function$;

-- ---------------------------------------------------------------- counts and stars: a job with oneself does not count
CREATE OR REPLACE FUNCTION public.farm_service_refresh_provider_stats(p_account_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  UPDATE public.service_provider_profiles sp SET
    rating_count   = s.rated,
    rating_average = CASE WHEN s.rated >= (SELECT min_count FROM public.farm_service_rating_rule()) THEN s.average END,
    jobs_completed = s.done,
    updated_at     = now()
  FROM (SELECT count(*) FILTER (WHERE public.farm_service_rating_shown(r.rated_at, r.provider_rated_at))::integer AS rated,
               round(avg(r.farmer_rating) FILTER (WHERE public.farm_service_rating_shown(r.rated_at, r.provider_rated_at)), 2) AS average,
               count(*)::integer AS done
          FROM public.service_requests r
         WHERE r.provider_account_id = p_account_id AND r.farmer_id <> p_account_id AND r.status = 'DONE') s
  WHERE sp.account_id = p_account_id
$function$;

CREATE OR REPLACE FUNCTION public.farm_service_farmer_score(p_farmer_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
           'rating_count', s.rated,
           'rating_average', CASE WHEN s.rated >= (SELECT min_count FROM public.farm_service_rating_rule()) THEN s.average END,
           'jobs_completed', s.done)
    FROM (SELECT count(*) FILTER (WHERE public.farm_service_rating_shown(r.provider_rated_at, r.rated_at))::integer AS rated,
                 round(avg(r.provider_rating) FILTER (WHERE public.farm_service_rating_shown(r.provider_rated_at, r.rated_at)), 2) AS average,
                 count(*)::integer AS done
            FROM public.service_requests r
           WHERE r.farmer_id = p_farmer_id AND r.provider_account_id <> p_farmer_id AND r.status = 'DONE') s
$function$;

-- ---------------------------------------------------------------- what each side reads
CREATE OR REPLACE FUNCTION public.provider_request_card(p_request_id uuid, p_account_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'id', r.id, 'kind', r.kind, 'family_code', r.family_code, 'category_code', r.category_code,
    'status', r.status, 'is_direct', r.target_account_id IS NOT NULL,
    'quantity', r.quantity, 'quantity_unit', r.quantity_unit, 'needed_date', r.needed_date,
    'quoted_rate', r.quoted_rate, 'currency', r.currency,
    'distance_km', round(public.farm_service_land_distance(r.land_id, p_account_id)),
    'my_service', (SELECT jsonb_build_object('id', s.id, 'title', s.title, 'base_rate', s.base_rate, 'pricing_unit', s.pricing_unit)
                     FROM public.provider_services s
                    WHERE s.account_id = p_account_id AND s.status = 'ACTIVE'
                      AND (s.id = r.provider_service_id OR (r.provider_service_id IS NULL AND s.category_code = r.category_code))
                    ORDER BY (s.id = r.provider_service_id) DESC, s.created_at LIMIT 1),
    'plant', (SELECT jsonb_build_object('crop_id', np.crop_id, 'item_kind', np.item_kind, 'variety_name_local', np.variety_name_local,
                       'variety_names', (SELECT jsonb_build_object('en', mp.name, 'hi', mp.label_hi, 'mr', mp.label_mr)
                                           FROM public.master_products mp WHERE mp.id = np.variety_id),
                       'photo_path', np.photo_paths[1])
                FROM public.nursery_products np WHERE np.id = r.nursery_product_id),
    'my_offer', (SELECT jsonb_build_object('rate', o.rate, 'pricing_unit', o.pricing_unit, 'offer_date', o.offer_date, 'status', o.status)
                   FROM public.service_request_offers o WHERE o.request_id = r.id AND o.account_id = p_account_id),
    -- what was agreed, and the words of the finish, are for the two people of the job
    'agreed_rate', CASE WHEN r.provider_account_id = p_account_id THEN r.agreed_rate END,
    'agreed_unit', CASE WHEN r.provider_account_id = p_account_id THEN r.agreed_unit END,
    'agreed_date', CASE WHEN r.provider_account_id = p_account_id THEN r.agreed_date END,
    'provider_done_at', CASE WHEN r.provider_account_id = p_account_id THEN r.provider_done_at END,
    'farmer_done_at', CASE WHEN r.provider_account_id = p_account_id THEN r.farmer_done_at END,
    'farmer_not_done_at', CASE WHEN r.provider_account_id = p_account_id THEN r.farmer_not_done_at END,
    'can_close_alone', r.provider_account_id = p_account_id AND r.status = 'CONFIRMED' AND public.farm_service_no_answer(r.provider_done_at),
    'cancelled_by', r.cancelled_by, 'created_at', r.created_at,
    'farmer_rating', CASE WHEN public.farm_service_rating_shown(r.rated_at, r.provider_rated_at) THEN r.farmer_rating END,
    'farmer_rating_tags', CASE WHEN public.farm_service_rating_shown(r.rated_at, r.provider_rated_at) THEN to_jsonb(r.farmer_rating_tags) END,
    'my_rating', CASE WHEN r.provider_account_id = p_account_id THEN r.provider_rating END,
    'my_rating_tags', CASE WHEN r.provider_account_id = p_account_id THEN to_jsonb(r.provider_rating_tags) END,
    'rating_due', r.provider_account_id = p_account_id AND r.status = 'DONE' AND r.provider_rating IS NULL,
    'farmer_score', public.farm_service_farmer_score(r.farmer_id),
    'farmer', CASE WHEN r.provider_account_id = p_account_id AND r.status IN ('CONFIRMED', 'DONE') THEN (
                SELECT jsonb_build_object('name', a.display_name,
                         -- after the job the number stays for a while, the place of the land does not
                         'mobile', CASE WHEN r.status = 'CONFIRMED'
                                          OR r.done_at > now() - make_interval(days => coalesce((public.farm_services_policy() ->> 'contact_days_after_done')::integer, 30))
                                        THEN a.mobile_number END,
                         'land_name', l.name, 'village', coalesce(v.name, l.village::text),
                         'lat', CASE WHEN r.status = 'CONFIRMED' THEN l.center_lat END,
                         'lon', CASE WHEN r.status = 'CONFIRMED' THEN l.center_lon END)
                  FROM public.lands l
                  LEFT JOIN public.accounts a ON a.id = r.farmer_id
                  LEFT JOIN public.villages v ON v.id = l.village_id
                 WHERE l.id = r.land_id) END)
    FROM public.service_requests r WHERE r.id = p_request_id
$function$;

CREATE OR REPLACE FUNCTION public.provider_requests_inbox()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_account uuid;
  v_today   date := public.farm_services_today();
  v_new     jsonb;
  v_waiting jsonb;
  v_jobs    jsonb;
  v_past    jsonb;
  v_lost    jsonb;
BEGIN
  SELECT s.account_id INTO v_account FROM public.provider_session_account() s;

  SELECT coalesce(jsonb_agg(public.provider_request_card(x.id, v_account) ORDER BY x.needed_date, x.created_at), '[]'::jsonb) INTO v_new
    FROM (SELECT r.id, r.needed_date, r.created_at FROM public.service_requests r
           WHERE r.status = 'OPEN' AND r.needed_date >= v_today
             AND (r.target_account_id = v_account
                  OR (r.target_account_id IS NULL AND r.category_code IN (
                        SELECT s.category_code FROM public.provider_services s
                         WHERE s.account_id = v_account AND s.status = 'ACTIVE')))
             AND public.provider_request_visible(r.id, v_account)
           ORDER BY r.needed_date, r.created_at LIMIT 50) x;

  SELECT coalesce(jsonb_agg(public.provider_request_card(r.id, v_account) ORDER BY r.needed_date), '[]'::jsonb) INTO v_waiting
    FROM public.service_requests r
    JOIN public.service_request_offers o ON o.request_id = r.id AND o.account_id = v_account AND o.status = 'PENDING'
   WHERE r.status = 'OPEN' AND o.offer_date >= v_today;

  SELECT coalesce(jsonb_agg(public.provider_request_card(r.id, v_account) ORDER BY r.agreed_date), '[]'::jsonb) INTO v_jobs
    FROM public.service_requests r WHERE r.provider_account_id = v_account AND r.status = 'CONFIRMED';

  SELECT coalesce(jsonb_agg(public.provider_request_card(x.id, v_account) ORDER BY x.updated_at DESC), '[]'::jsonb) INTO v_past
    FROM (SELECT r.id, r.updated_at FROM public.service_requests r
           WHERE r.provider_account_id = v_account AND r.status IN ('DONE', 'CANCELLED')
           ORDER BY r.updated_at DESC LIMIT 15) x;

  -- his answers of the last two weeks that the farmer did not take
  SELECT coalesce(jsonb_agg(public.provider_request_card(x.id, v_account) ORDER BY x.updated_at DESC), '[]'::jsonb) INTO v_lost
    FROM (SELECT r.id, o.updated_at FROM public.service_request_offers o JOIN public.service_requests r ON r.id = o.request_id
           WHERE o.account_id = v_account AND o.status IN ('CLOSED', 'DECLINED') AND o.updated_at > now() - interval '14 days'
           ORDER BY o.updated_at DESC LIMIT 10) x;

  RETURN jsonb_build_object('new', v_new, 'waiting', v_waiting, 'jobs', v_jobs, 'past', v_past, 'not_chosen', v_lost);
END
$function$;

CREATE OR REPLACE FUNCTION public.farm_service_requests_mine()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid := public.farm_services_farmer();
  v_today  date := public.farm_services_today();
BEGIN
  RETURN coalesce((
    SELECT jsonb_agg(x.item ORDER BY x.rank, x.created_at DESC)
      FROM (
        SELECT r.created_at,
               CASE WHEN r.status = 'CONFIRMED' AND r.provider_done_at IS NOT NULL THEN -1
                    WHEN r.status = 'OPEN' AND (r.needed_date >= v_today OR EXISTS (SELECT 1 FROM public.service_request_offers lo WHERE lo.request_id = r.id AND lo.status = 'PENDING' AND lo.offer_date >= v_today)) THEN 0
                    WHEN r.status = 'CONFIRMED' THEN 1
                    WHEN r.status = 'DONE' AND r.farmer_rating IS NULL THEN 2 ELSE 3 END AS rank,
               jsonb_build_object(
                 'id', r.id, 'kind', r.kind, 'family_code', r.family_code, 'category_code', r.category_code,
                 'status', CASE WHEN r.status = 'OPEN' AND r.needed_date < v_today AND NOT EXISTS (SELECT 1 FROM public.service_request_offers lo WHERE lo.request_id = r.id AND lo.status = 'PENDING' AND lo.offer_date >= v_today) THEN 'EXPIRED' ELSE r.status END,
                 'is_direct', r.target_account_id IS NOT NULL,
                 'service_title', (SELECT s.title FROM public.provider_services s WHERE s.id = r.provider_service_id),
                 'plant', (SELECT jsonb_build_object('crop_id', np.crop_id, 'item_kind', np.item_kind, 'variety_name_local', np.variety_name_local,
                                    'variety_names', (SELECT jsonb_build_object('en', mp.name, 'hi', mp.label_hi, 'mr', mp.label_mr)
                                                        FROM public.master_products mp WHERE mp.id = np.variety_id),
                                    'photo_path', np.photo_paths[1])
                             FROM public.nursery_products np WHERE np.id = r.nursery_product_id),
                 'land', (SELECT jsonb_build_object('id', l.id, 'name', l.name) FROM public.lands l WHERE l.id = r.land_id),
                 'quantity', r.quantity, 'quantity_unit', r.quantity_unit, 'needed_date', r.needed_date,
                 'quoted_rate', r.quoted_rate, 'currency', r.currency,
                 'agreed_rate', r.agreed_rate, 'agreed_unit', r.agreed_unit, 'agreed_date', r.agreed_date,
                 'provider_done_at', r.provider_done_at, 'farmer_done_at', r.farmer_done_at, 'farmer_not_done_at', r.farmer_not_done_at,
                 'can_close_alone', r.status = 'CONFIRMED' AND public.farm_service_no_answer(r.farmer_done_at),
                 'cancelled_by', r.cancelled_by, 'farmer_rating', r.farmer_rating, 'created_at', r.created_at,
                 'farmer_rating_tags', to_jsonb(r.farmer_rating_tags),
                 'provider_rating', CASE WHEN public.farm_service_rating_shown(r.provider_rated_at, r.rated_at) THEN r.provider_rating END,
                 'provider_rating_tags', CASE WHEN public.farm_service_rating_shown(r.provider_rated_at, r.rated_at) THEN to_jsonb(r.provider_rating_tags) END,
                 'provider', (SELECT jsonb_build_object('account_id', sp.account_id, 'public_name', sp.public_name,
                                       'mobile', CASE WHEN r.status IN ('CONFIRMED', 'DONE') THEN a.mobile_number END)
                                FROM public.service_provider_profiles sp
                                LEFT JOIN public.accounts a ON a.id = sp.account_id
                               WHERE sp.account_id = coalesce(r.provider_account_id, r.target_account_id)),
                 'offers', coalesce((
                   SELECT jsonb_agg(jsonb_build_object(
                            'id', o.id, 'public_name', sp.public_name, 'rating_average', sp.rating_average,
                            'rating_count', sp.rating_count, 'distance_km', public.farm_service_land_distance(r.land_id, o.account_id),
                            'rate', o.rate, 'pricing_unit', o.pricing_unit, 'offer_date', o.offer_date) ORDER BY o.created_at)
                     FROM public.service_request_offers o
                     JOIN public.service_provider_profiles sp ON sp.account_id = o.account_id
                    WHERE o.request_id = r.id AND o.status = 'PENDING' AND r.status = 'OPEN' AND o.offer_date >= v_today
                      AND sp.listing_status = 'LISTED'), '[]'::jsonb)
               ) AS item
          FROM public.service_requests r
         WHERE r.farmer_id = v_farmer
         ORDER BY r.created_at DESC
         LIMIT 40) x), '[]'::jsonb);
END
$function$;

CREATE OR REPLACE FUNCTION public.farm_services_nearby()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer  uuid := public.farm_services_farmer();
  v_today   date := public.farm_services_today();
  v_located boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.lands l WHERE l.farmer_id = v_farmer AND coalesce(l.is_active, true) AND l.deleted_at IS NULL
                   AND l.center_lat IS NOT NULL AND l.center_lon IS NOT NULL) INTO v_located;
  RETURN jsonb_build_object(
    'located', v_located,
    'requests', (SELECT jsonb_build_object(
                   'offers_waiting', count(*) FILTER (WHERE r.status = 'OPEN' AND EXISTS (SELECT 1 FROM public.service_request_offers o
                                                                     WHERE o.request_id = r.id AND o.status = 'PENDING' AND o.offer_date >= v_today)),
                   'open',           count(*) FILTER (WHERE r.status = 'OPEN' AND r.needed_date >= v_today),
                   'booked',         count(*) FILTER (WHERE r.status = 'CONFIRMED'),
                   'to_confirm',     count(*) FILTER (WHERE r.status = 'CONFIRMED' AND r.provider_done_at IS NOT NULL AND r.farmer_done_at IS NULL),
                   'to_rate',        count(*) FILTER (WHERE r.status = 'DONE' AND r.farmer_rating IS NULL))
                   FROM public.service_requests r WHERE r.farmer_id = v_farmer),
    'families', coalesce((
      SELECT jsonb_agg(jsonb_build_object('code', fam.code, 'label_en', fam.label_en, 'count', (
               SELECT count(DISTINCT n.account_id)
                 FROM public.farm_services_reachable() n
                WHERE EXISTS (SELECT 1 FROM public.provider_services s
                               JOIN public.service_categories c ON c.code = s.category_code
                              WHERE s.account_id = n.account_id AND s.status = 'ACTIVE' AND c.parent_code = fam.code)
                   OR (fam.code = 'NURSERY' AND EXISTS (SELECT 1 FROM public.nursery_products np
                                                         WHERE np.account_id = n.account_id AND np.status = 'ACTIVE'))))
                        ORDER BY fam.sort_order, fam.code)
        FROM public.service_categories fam WHERE fam.parent_code IS NULL AND fam.is_active), '[]'::jsonb));
END
$function$;

-- ---------------------------------------------------------------- who may call what
REVOKE ALL ON FUNCTION public.farm_service_finish(uuid, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.farm_service_finish(uuid, text, uuid, jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.farm_service_no_answer(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.farm_service_no_answer(timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.farm_service_work_confirm(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.farm_service_work_confirm(uuid, boolean) TO anon, authenticated, service_role;

-- The stored job and star counts, made again by the rule above (a number worked out from the jobs; no job is changed).
SELECT public.farm_service_refresh_provider_stats(sp.account_id) FROM public.service_provider_profiles sp;

-- ---------------------------------------------------------------- check after running (all three must be true)
SELECT
  (SELECT count(*) = 3 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'service_requests'
      AND column_name IN ('provider_done_at', 'farmer_done_at', 'farmer_not_done_at'))                                     AS columns_ready,
  (SELECT (config_value ->> 'done_needs_both')::boolean FROM public.system_config WHERE config_key = 'farm_services_policy') AS both_must_confirm,
  NOT EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'public'
      AND table_name IN ('service_requests', 'service_request_offers', 'service_request_events') AND grantee IN ('anon', 'authenticated')) AS tables_closed;
