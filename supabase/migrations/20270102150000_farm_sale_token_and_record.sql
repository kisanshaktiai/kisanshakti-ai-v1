-- Repo: kisanshakti-ai-v1 (farmer app), branch living-farm-ui. Needs 20270102090000_farm_sale_place_terms_safety.sql.
--
-- A token that is never used twice, and a record of every step of a booking.
--   * Token: the farmer's own code and the count of his bookings, e.g. KIS000012-57. The count never starts again. People say only "57".
--   * produce_order_events: who did what and when. Written by triggers, so no function can forget it; nobody can change or erase a line.
--   * The place of the sale (village, taluka, district, state) is kept with the booking, as it was when it was booked.
--   * produce_admin_*: search, record and answers to problems for the admin panel. Only signed-in platform admins with the module "tenants".
-- Nothing is deleted. It may run more than once.

-- ================================================================ 1. the booking
ALTER TABLE public.produce_orders
  ADD COLUMN IF NOT EXISTS booking_no    text,
  ADD COLUMN IF NOT EXISTS sale_place    text,
  ADD COLUMN IF NOT EXISTS sale_taluka   text,
  ADD COLUMN IF NOT EXISTS sale_district text,
  ADD COLUMN IF NOT EXISTS sale_state    text;
COMMENT ON COLUMN public.produce_orders.booking_no IS 'The full token: farmer code - token_no. Set once by a trigger, never changed, never used again.';
COMMENT ON COLUMN public.produce_orders.token_no   IS 'Counts all bookings of one farmer; never starts again.';
COMMENT ON COLUMN public.produce_orders.sale_place IS 'Where he sold when this was booked; empty area columns mean that the land has no known taluka.';
CREATE SEQUENCE IF NOT EXISTS public.produce_seller_no;
REVOKE ALL ON SEQUENCE public.produce_seller_no FROM PUBLIC, anon, authenticated;

-- ================================================================ 2. the record
CREATE TABLE IF NOT EXISTS public.produce_order_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   uuid NOT NULL REFERENCES public.produce_orders(id),
  at         timestamptz NOT NULL DEFAULT now(),
  who        text NOT NULL CHECK (who IN ('CUSTOMER', 'FARMER', 'OFFICE', 'SYSTEM')),
  what       text NOT NULL CHECK (what ~ '^[A-Z_]{2,30}$'),
  detail     jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS produce_order_events_order_idx ON public.produce_order_events (order_id, id);
COMMENT ON TABLE public.produce_order_events IS 'Every step of a booking of the produce sale. Lines are added by triggers on produce_orders, produce_stalls and produce_reports; they are never changed or erased.';
ALTER TABLE public.produce_order_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.produce_order_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.produce_order_events TO service_role;

CREATE OR REPLACE FUNCTION public.produce_order_events_keep()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'BOOKING_RECORD_IS_FINAL';
END
$function$;
DROP TRIGGER IF EXISTS produce_order_events_keep ON public.produce_order_events;
CREATE TRIGGER produce_order_events_keep BEFORE UPDATE OR DELETE ON public.produce_order_events FOR EACH ROW EXECUTE FUNCTION public.produce_order_events_keep();
DROP TRIGGER IF EXISTS produce_order_events_keep_all ON public.produce_order_events;
CREATE TRIGGER produce_order_events_keep_all BEFORE TRUNCATE ON public.produce_order_events FOR EACH STATEMENT EXECUTE FUNCTION public.produce_order_events_keep();

-- ================================================================ 3. the token
/* The next token of a farmer. p_day is no longer used: the count never starts again. The lock lasts until the booking is saved. */
CREATE OR REPLACE FUNCTION public.produce_next_token(p_farmer_id uuid, p_day date)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('produce_token:' || p_farmer_id::text, 0));
  RETURN (SELECT coalesce(max(o.token_no), 0) + 1 FROM public.produce_orders o WHERE o.farmer_id = p_farmer_id AND o.booking_no IS NOT NULL);
END
$function$;

/* The farmer's code in his tokens: his farmer code; a farmer without one gets a seller code with his first booking and keeps it. */
CREATE OR REPLACE FUNCTION public.produce_seller_code(p_farmer_id uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v text;
BEGIN
  -- once his first token is given the code stays, whatever happens to farmers.farmer_code
  SELECT regexp_replace(o.booking_no, '-[0-9]+$', '') INTO v FROM public.produce_orders o WHERE o.farmer_id = p_farmer_id AND o.booking_no IS NOT NULL ORDER BY o.token_no LIMIT 1;
  IF v IS NULL THEN SELECT upper(nullif(regexp_replace(f.farmer_code, '[^A-Za-z0-9]', '', 'g'), '')) INTO v FROM public.farmers f WHERE f.id = p_farmer_id; END IF;
  RETURN coalesce(v, 'S' || lpad(nextval('public.produce_seller_no')::text, 6, '0'));
END
$function$;

/* Taluka, district and state of a village, else of a land. Names as they stand in our tables; empty when not known. */
CREATE OR REPLACE FUNCTION public.produce_sale_area(p_land_id uuid, p_village_id uuid)
 RETURNS TABLE (taluka text, district text, state text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce(v.taluka, l.taluka), coalesce(v.district, l.district), coalesce(v.state, l.state)
    FROM (SELECT 1) one
    LEFT JOIN LATERAL (SELECT t.name AS taluka, d.name AS district, s.name AS state FROM public.villages x
                         JOIN public.talukas t ON t.id = x.taluka_id JOIN public.districts d ON d.id = t.district_id JOIN public.states s ON s.id = d.state_id
                        WHERE x.id = p_village_id) v ON true
    LEFT JOIN LATERAL (SELECT coalesce(t.name, nullif(btrim(x.taluka), '')) AS taluka, coalesce(d.name, nullif(btrim(x.district), '')) AS district, coalesce(s.name, nullif(btrim(x.state), '')) AS state
                         FROM public.lands x LEFT JOIN public.talukas t ON t.id = x.taluka_id LEFT JOIN public.districts d ON d.id = x.district_id LEFT JOIN public.states s ON s.id = x.state_id
                        WHERE x.id = p_land_id) l ON true
$function$;

/* Gives a booking its token and keeps the place of the sale with it. Both stay as they are afterwards. */
CREATE OR REPLACE FUNCTION public.produce_order_number()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  s record;
  i record;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.booking_no IS NOT NULL THEN
    NEW.booking_no := OLD.booking_no; NEW.token_no := OLD.token_no;
    NEW.sale_place := OLD.sale_place; NEW.sale_taluka := OLD.sale_taluka; NEW.sale_district := OLD.sale_district; NEW.sale_state := OLD.sale_state;
    RETURN NEW;
  END IF;
  NEW.token_no   := public.produce_next_token(NEW.farmer_id, NEW.needed_on);
  NEW.booking_no := public.produce_seller_code(NEW.farmer_id) || '-' || NEW.token_no;
  SELECT x.land_id, x.village_id, x.place_name INTO s FROM public.produce_stalls x WHERE x.farmer_id = NEW.farmer_id;
  SELECT x.land_id, x.place_name INTO i FROM public.produce_items x WHERE x.id = NEW.item_id;
  NEW.sale_place := coalesce(s.place_name, i.place_name);
  SELECT a.taluka, a.district, a.state INTO NEW.sale_taluka, NEW.sale_district, NEW.sale_state
    FROM public.produce_sale_area(CASE WHEN s.place_name IS NULL THEN i.land_id ELSE s.land_id END, s.village_id) a;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS produce_order_number ON public.produce_orders;
CREATE TRIGGER produce_order_number BEFORE INSERT OR UPDATE ON public.produce_orders FOR EACH ROW EXECUTE FUNCTION public.produce_order_number();

-- the old rule (one token for each farmer and day) goes; bookings made until now get their number in the order in which they were fixed
DROP INDEX IF EXISTS public.produce_orders_token_key;
DO $do$
DECLARE r record;
BEGIN
  FOR r IN SELECT o.id FROM public.produce_orders o WHERE o.booking_no IS NULL ORDER BY o.farmer_id, o.accepted_at NULLS LAST, o.created_at, o.id LOOP
    UPDATE public.produce_orders SET updated_at = updated_at WHERE id = r.id;
  END LOOP;
END
$do$;
CREATE UNIQUE INDEX IF NOT EXISTS produce_orders_booking_no_key   ON public.produce_orders (booking_no text_pattern_ops);
CREATE UNIQUE INDEX IF NOT EXISTS produce_orders_farmer_token_key ON public.produce_orders (farmer_id, token_no) WHERE token_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS produce_orders_created_idx ON public.produce_orders (created_at DESC, id);
CREATE INDEX IF NOT EXISTS produce_orders_area_idx    ON public.produce_orders (sale_state, sale_district, sale_taluka, created_at DESC);

-- ================================================================ 4. what writes the record
CREATE OR REPLACE FUNCTION public.produce_order_booked(o public.produce_orders)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_strip_nulls(jsonb_build_object('quantity', o.quantity, 'unit_code', o.unit_code, 'unit_price', o.unit_price, 'amount', o.amount, 'currency', o.currency, 'way', o.way, 'needed_on', o.needed_on,
           'place', o.sale_place, 'spot', s.spot, 'from', to_char(s.start_time, 'HH24:MI'), 'to', to_char(s.end_time, 'HH24:MI'), 'lat', s.lat, 'lon', s.lon))
    FROM (SELECT 1) one LEFT JOIN public.produce_stalls s ON s.farmer_id = o.farmer_id
$function$;

CREATE OR REPLACE FUNCTION public.produce_order_log()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.produce_order_events (order_id, who, what, detail) VALUES (NEW.id, 'CUSTOMER', 'BOOKED', public.produce_order_booked(NEW));
    RETURN NULL;
  END IF;
  INSERT INTO public.produce_order_events (order_id, who, what, detail)
  SELECT NEW.id, x.who, x.what, x.detail FROM (VALUES
    (1, OLD.status = 'ASKED' AND NEW.status = 'ACCEPTED', 'FARMER', 'ACCEPTED', '{}'::jsonb),
    (2, OLD.status <> 'DECLINED' AND NEW.status = 'DECLINED', 'FARMER', 'DECLINED', '{}'::jsonb),
    (3, OLD.status <> 'CANCELLED' AND NEW.status = 'CANCELLED', CASE WHEN NEW.close_reason = 'NO_WORD' THEN 'SYSTEM' ELSE coalesce(NEW.closed_by, 'SYSTEM') END, coalesce(NEW.close_reason, 'CANCELLED'), '{}'::jsonb),
    (4, OLD.farmer_given_at IS NULL AND NEW.farmer_given_at IS NOT NULL, 'FARMER', 'GIVEN', '{}'::jsonb),
    (5, NEW.customer_not_got_at IS NOT NULL AND NEW.customer_not_got_at IS DISTINCT FROM OLD.customer_not_got_at, 'CUSTOMER', 'NOT_GOT', '{}'::jsonb),
    (6, OLD.customer_got_at IS NULL AND NEW.customer_got_at IS NOT NULL, 'CUSTOMER', 'GOT', '{}'::jsonb),
    (7, OLD.customer_paid_at IS NULL AND NEW.customer_paid_at IS NOT NULL, 'CUSTOMER', 'PAID', '{}'::jsonb),
    (8, OLD.farmer_paid_at IS NULL AND NEW.farmer_paid_at IS NOT NULL, 'FARMER', 'MONEY', jsonb_build_object('payment_method', NEW.payment_method)),
    (9, OLD.status <> 'DONE' AND NEW.status = 'DONE', 'SYSTEM', 'DONE', '{}'::jsonb)) x(n, yes, who, what, detail)
   WHERE x.yes ORDER BY x.n;
  RETURN NULL;
END
$function$;
DROP TRIGGER IF EXISTS produce_order_log ON public.produce_orders;
CREATE TRIGGER produce_order_log AFTER INSERT OR UPDATE ON public.produce_orders FOR EACH ROW EXECUTE FUNCTION public.produce_order_log();

/* Place, days or hours changed: written to each booking that is still to come, with what it was before. */
CREATE OR REPLACE FUNCTION public.produce_stall_log()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.produce_order_events (order_id, who, what, detail)
  SELECT o.id, 'FARMER', 'PLACE_CHANGED', jsonb_build_object(
           'before', jsonb_build_object('place', OLD.place_name, 'spot', OLD.spot, 'from', to_char(OLD.start_time, 'HH24:MI'), 'to', to_char(OLD.end_time, 'HH24:MI'), 'weekdays', OLD.weekdays, 'lat', OLD.lat, 'lon', OLD.lon),
           'after',  jsonb_build_object('place', NEW.place_name, 'spot', NEW.spot, 'from', to_char(NEW.start_time, 'HH24:MI'), 'to', to_char(NEW.end_time, 'HH24:MI'), 'weekdays', NEW.weekdays, 'lat', NEW.lat, 'lon', NEW.lon))
    FROM public.produce_orders o
   WHERE o.farmer_id = NEW.farmer_id AND o.status = 'ACCEPTED' AND o.farmer_given_at IS NULL AND o.customer_got_at IS NULL AND o.needed_on >= public.farm_services_today();
  RETURN NULL;
END
$function$;
DROP TRIGGER IF EXISTS produce_stall_log ON public.produce_stalls;
CREATE TRIGGER produce_stall_log AFTER UPDATE ON public.produce_stalls FOR EACH ROW
  WHEN ((OLD.place_name, OLD.spot, OLD.lat, OLD.lon, OLD.weekdays, OLD.start_time, OLD.end_time) IS DISTINCT FROM (NEW.place_name, NEW.spot, NEW.lat, NEW.lon, NEW.weekdays, NEW.start_time, NEW.end_time))
  EXECUTE FUNCTION public.produce_stall_log();

/* A problem that was reported, and the answer of the office. */
CREATE OR REPLACE FUNCTION public.produce_report_log()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.produce_order_events (order_id, who, what, detail) VALUES (NEW.order_id, NEW.side, 'PROBLEM', jsonb_build_object('reason', NEW.reason, 'side', NEW.side));
  ELSIF NEW.answer IS DISTINCT FROM OLD.answer AND NEW.answer IS NOT NULL THEN
    INSERT INTO public.produce_order_events (order_id, who, what, detail) VALUES (NEW.order_id, 'OFFICE', 'ANSWERED', jsonb_build_object('reason', NEW.reason, 'side', NEW.side, 'answer', NEW.answer));
  END IF;
  RETURN NULL;
END
$function$;
DROP TRIGGER IF EXISTS produce_report_log ON public.produce_reports;
CREATE TRIGGER produce_report_log AFTER INSERT OR UPDATE ON public.produce_reports FOR EACH ROW EXECUTE FUNCTION public.produce_report_log();

-- bookings made before the record began: what their own dates still tell
INSERT INTO public.produce_order_events (order_id, at, who, what, detail)
SELECT o.id, x.at, x.who, x.what, x.detail
  FROM public.produce_orders o
 CROSS JOIN LATERAL (VALUES
    (1, o.created_at, 'CUSTOMER', 'BOOKED', public.produce_order_booked(o) - 'spot' - 'from' - 'to' - 'lat' - 'lon'),
    (2, CASE WHEN o.accepted_at > o.created_at THEN o.accepted_at END, 'FARMER', 'ACCEPTED', '{}'::jsonb),
    (3, o.farmer_given_at, 'FARMER', 'GIVEN', '{}'::jsonb),
    (4, o.customer_not_got_at, 'CUSTOMER', 'NOT_GOT', '{}'::jsonb),
    (5, o.customer_got_at, 'CUSTOMER', 'GOT', '{}'::jsonb),
    (6, o.customer_paid_at, 'CUSTOMER', 'PAID', '{}'::jsonb),
    (7, o.farmer_paid_at, 'FARMER', 'MONEY', jsonb_build_object('payment_method', o.payment_method)),
    (8, o.done_at, 'SYSTEM', 'DONE', '{}'::jsonb),
    (9, CASE WHEN o.status = 'DECLINED' THEN o.closed_at END, 'FARMER', 'DECLINED', '{}'::jsonb),
    (10, CASE WHEN o.status = 'CANCELLED' THEN o.closed_at END, CASE WHEN o.close_reason = 'NO_WORD' THEN 'SYSTEM' ELSE coalesce(o.closed_by, 'SYSTEM') END, coalesce(o.close_reason, 'CANCELLED'), '{}'::jsonb)
  ) x(n, at, who, what, detail)
 WHERE x.at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.produce_order_events e WHERE e.order_id = o.id)
 ORDER BY o.created_at, o.id, x.at, x.n;

-- ================================================================ 5. farmer and customer
/* One order as one side may see it. Name, number and the way to the place only between yes and contact_days after the end. Now with the full token. */
CREATE OR REPLACE FUNCTION public.produce_order_card(o public.produce_orders, p_side text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
           'id', o.id, 'item_id', o.item_id, 'crop_id', o.crop_id, 'goods', public.produce_goods_card(o.goods_code), 'unit_code', o.unit_code, 'quantity', o.quantity,
           'base', u.base, 'base_quantity', o.base_quantity, 'unit_price', o.unit_price, 'amount', o.amount, 'currency', o.currency,
           'way', o.way, 'needed_on', o.needed_on, 'status', o.status, 'created_at', o.created_at,
           'expired', o.status = 'ASKED' AND x.late, 'distance_km', o.distance_km,
           'place', CASE WHEN p_side = 'FARMER' THEN o.customer_place ELSE coalesce(s.place_name, i.place_name) END,
           'farmer_given_at', o.farmer_given_at, 'customer_got_at', o.customer_got_at, 'customer_not_got_at', o.customer_not_got_at,
           'farmer_paid_at', o.farmer_paid_at, 'customer_paid_at', o.customer_paid_at, 'payment_method', o.payment_method,
           'done_at', o.done_at, 'closed_by', o.closed_by, 'close_reason', o.close_reason, 'token', o.token_no, 'booking_no', o.booking_no,
           'sale', CASE WHEN s.farmer_id IS NOT NULL AND o.status = 'ACCEPTED' THEN jsonb_build_object('from', to_char(s.start_time, 'HH24:MI'), 'to', to_char(s.end_time, 'HH24:MI'), 'spot', s.spot,
             'changed', p_side = 'CUSTOMER' AND o.token_no IS NOT NULL AND s.changed_at > o.created_at) END,
           -- the first deals of two people: both are reminded to meet and not to pay before
           'deal', CASE WHEN o.status = 'ACCEPTED' AND d.n < (public.produce_policy() ->> 'first_deals')::integer THEN d.n + 1 END, 'first_deals', (public.produce_policy() ->> 'first_deals')::integer,
           'may_miss', p_side = 'FARMER' AND public.produce_may_miss(o), 'can_report', o.accepted_at IS NOT NULL,
           'reports', coalesce((SELECT jsonb_agg(jsonb_build_object('reason', r.reason, 'status', r.status, 'answer', r.answer, 'created_at', r.created_at) ORDER BY r.created_at) FROM public.produce_reports r WHERE r.order_id = o.id AND r.reporter_id = CASE WHEN p_side = 'FARMER' THEN o.farmer_id ELSE o.customer_id END), '[]'::jsonb),
           'blocked', EXISTS (SELECT 1 FROM public.account_blocks b WHERE b.lifted_at IS NULL AND b.account_id = CASE WHEN p_side = 'FARMER' THEN o.farmer_id ELSE o.customer_id END AND b.blocked_id = CASE WHEN p_side = 'FARMER' THEN o.customer_id ELSE o.farmer_id END))
      || CASE WHEN x.open THEN jsonb_build_object('name', a.display_name, 'mobile', a.mobile_number) ELSE '{}'::jsonb END
      || CASE WHEN x.open AND p_side = 'CUSTOMER' AND o.way = 'PICKUP' AND o.status = 'ACCEPTED'
              THEN jsonb_build_object('lat', coalesce(s.lat, l.center_lat, i.lat), 'lon', coalesce(s.lon, l.center_lon, i.lon)) ELSE '{}'::jsonb END
      || CASE WHEN p_side = 'FARMER'
              THEN jsonb_build_object('my_stars', o.customer_rating, 'my_tags', o.customer_tags, 'score', public.produce_customer_score(o.customer_id))
                || CASE WHEN public.farm_service_rating_shown(o.customer_rated_at, o.farmer_rated_at)
                        THEN jsonb_build_object('got_goods_stars', o.goods_rating, 'got_tags', o.goods_tags, 'got_stars', o.farmer_rating) ELSE '{}'::jsonb END
              ELSE jsonb_build_object('my_goods_stars', o.goods_rating, 'my_tags', o.goods_tags, 'my_stars', o.farmer_rating)
                || CASE WHEN public.farm_service_rating_shown(o.farmer_rated_at, o.customer_rated_at)
                        THEN jsonb_build_object('got_stars', o.customer_rating, 'got_tags', o.customer_tags) ELSE '{}'::jsonb END END
    FROM public.produce_items i
    JOIN public.produce_units u ON u.code = o.unit_code
    LEFT JOIN public.lands l ON l.id = i.land_id AND l.farmer_id = o.farmer_id AND l.deleted_at IS NULL
    LEFT JOIN public.produce_stalls s ON s.farmer_id = o.farmer_id
    CROSS JOIN LATERAL (SELECT count(*)::integer AS n FROM public.produce_orders z WHERE z.farmer_id = o.farmer_id AND z.customer_id = o.customer_id AND z.status = 'DONE') d
    JOIN public.accounts a ON a.id = CASE WHEN p_side = 'FARMER' THEN o.customer_id ELSE o.farmer_id END
    CROSS JOIN LATERAL (SELECT
      o.created_at < now() - make_interval(hours => (public.produce_policy() ->> 'answer_hours')::integer) AS late,
      o.status = 'ACCEPTED' OR (o.status = 'DONE' AND o.done_at > now() - make_interval(days => (public.produce_policy() ->> 'contact_days')::integer)) AS open) x
   WHERE i.id = o.item_id
$function$;

/* The record of one booking for one of its two people. A problem is shown only to the one who reported it; the exact place stays in the office. */
CREATE OR REPLACE FUNCTION public.produce_order_record(p_order_id uuid, p_side text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me uuid;
  o    public.produce_orders%ROWTYPE;
BEGIN
  IF p_side = 'FARMER' THEN v_me := public.produce_farmer(); ELSIF p_side = 'CUSTOMER' THEN v_me := public.produce_customer(); ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  SELECT * INTO o FROM public.produce_orders x WHERE x.id = p_order_id AND v_me = CASE WHEN p_side = 'FARMER' THEN x.farmer_id ELSE x.customer_id END;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_ORDER_NOT_FOUND'; END IF;
  RETURN jsonb_build_object('id', o.id, 'booking_no', o.booking_no, 'token', o.token_no, 'status', o.status,
    'events', coalesce((SELECT jsonb_agg(jsonb_build_object('at', e.at, 'who', e.who, 'what', e.what, 'detail',
                          CASE WHEN e.what = 'PLACE_CHANGED' THEN (e.detail -> 'after') - 'spot' - 'lat' - 'lon' ELSE e.detail - 'spot' - 'lat' - 'lon' - 'side' END) ORDER BY e.id)
                          FROM public.produce_order_events e WHERE e.order_id = o.id AND (e.what NOT IN ('PROBLEM', 'ANSWERED') OR e.detail ->> 'side' = p_side)), '[]'::jsonb));
END
$function$;

-- ================================================================ 6. the office (admin panel)
/* One booking as a line of the office list. */
CREATE OR REPLACE FUNCTION public.produce_admin_line(o public.produce_orders)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('id', o.id, 'booking_no', o.booking_no, 'status', o.status, 'close_reason', o.close_reason, 'created_at', o.created_at, 'needed_on', o.needed_on,
           'goods', coalesce((SELECT g.names FROM public.produce_goods g WHERE g.code = o.goods_code), (SELECT jsonb_build_object('en', c.value) FROM public.crops c WHERE c.id = o.crop_id)),
           'quantity', o.quantity, 'unit_code', o.unit_code, 'amount', o.amount, 'currency', o.currency,
           'farmer', f.display_name, 'customer', c.display_name, 'place', o.sale_place, 'taluka', o.sale_taluka, 'district', o.sale_district, 'state', o.sale_state,
           'given', o.farmer_given_at IS NOT NULL, 'got', o.customer_got_at IS NOT NULL, 'paid', o.customer_paid_at IS NOT NULL, 'money', o.farmer_paid_at IS NOT NULL,
           'open_problems', (SELECT count(*) FROM public.produce_reports r WHERE r.order_id = o.id AND r.status = 'OPEN'),
           'problems', (SELECT count(*) FROM public.produce_reports r WHERE r.order_id = o.id))
    FROM public.accounts f, public.accounts c WHERE f.id = o.farmer_id AND c.id = o.customer_id
$function$;

/* Search: a full token (also typed with spaces, small letters or without the zeros), a farmer code, a mobile number or a name; with filters. Newest first. */
CREATE OR REPLACE FUNCTION public.produce_admin_bookings(p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' SET plan_cache_mode TO 'force_custom_plan'
AS $function$
DECLARE
  v_q      text := upper(btrim(regexp_replace(coalesce(p ->> 'q', ''), '\s+', ' ', 'g')));
  v_digits text := regexp_replace(v_q, '[^0-9]', '', 'g');
  v_part   text[];
  v_no     text[];
  v_who    uuid[];
  v_state  text := nullif(p ->> 'state', '');
  v_dist   text := nullif(p ->> 'district', '');
  v_tal    text := nullif(p ->> 'taluka', '');
  v_show   text := coalesce(nullif(p ->> 'show', ''), 'ALL');
  v_from   date;
  v_to     date;
  v_limit  integer;
  v_skip   integer;
  v_rows   jsonb;
  v_total  integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_platform_module('tenants') THEN RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501'; END IF;
  BEGIN
    v_from := nullif(p ->> 'from', '')::date; v_to := nullif(p ->> 'to', '')::date;
    v_limit := least(greatest(coalesce((p ->> 'limit')::integer, 50), 1), 100); v_skip := greatest(coalesce((p ->> 'skip')::integer, 0), 0);
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow OR numeric_value_out_of_range THEN RAISE EXCEPTION 'invalid_input' USING ERRCODE = '22023';
  END;
  IF v_show NOT IN ('ALL', 'OPEN', 'DONE', 'CLOSED', 'PROBLEM', 'PROBLEM_OPEN') THEN RAISE EXCEPTION 'invalid_input' USING ERRCODE = '22023'; END IF;

  IF v_q <> '' THEN
    v_part := regexp_match(v_q, '^([A-Z]{1,6}) ?0*([0-9]{1,9})[ -]+0*([0-9]{1,9})$');
    IF v_part IS NOT NULL THEN
      v_no := ARRAY[v_part[1] || lpad(v_part[2], 6, '0') || '-' || v_part[3], regexp_replace(v_q, '[ -]+([0-9]+)$', '-\1')];
    ELSE
      v_part := regexp_match(v_q, '^([A-Z]{1,6}) ?0*([0-9]{1,9})-?$');
      IF v_part IS NOT NULL THEN
        v_who := ARRAY(SELECT f.id FROM public.farmers f WHERE f.farmer_code = v_part[1] || lpad(v_part[2], 6, '0')
                 UNION SELECT o.farmer_id FROM public.produce_orders o WHERE o.booking_no = v_part[1] || lpad(v_part[2], 6, '0') || '-1');
      ELSIF v_q ~ '^[0-9 +()-]+$' AND length(v_digits) >= 10 THEN
        v_who := ARRAY(SELECT a.id FROM public.accounts a WHERE a.mobile_number = right(v_digits, 10));
      ELSIF length(v_q) >= 3 THEN
        v_who := ARRAY(SELECT a.id FROM public.accounts a WHERE strpos(upper(a.display_name), v_q) > 0 LIMIT 200);
      ELSE v_who := '{}'; END IF;
    END IF;
  END IF;

  WITH m AS (
    SELECT o.id, o.created_at FROM public.produce_orders o
     WHERE (v_no IS NULL OR o.booking_no = ANY (v_no)) AND (v_who IS NULL OR o.farmer_id = ANY (v_who) OR o.customer_id = ANY (v_who))
       AND (v_state IS NULL OR o.sale_state = v_state) AND (v_dist IS NULL OR o.sale_district = v_dist) AND (v_tal IS NULL OR o.sale_taluka = v_tal)
       AND (v_from IS NULL OR o.needed_on >= v_from) AND (v_to IS NULL OR o.needed_on <= v_to)
       AND CASE v_show WHEN 'ALL' THEN true WHEN 'OPEN' THEN o.status IN ('ASKED', 'ACCEPTED') WHEN 'DONE' THEN o.status = 'DONE' WHEN 'CLOSED' THEN o.status IN ('DECLINED', 'CANCELLED')
             ELSE EXISTS (SELECT 1 FROM public.produce_reports r WHERE r.order_id = o.id AND (v_show = 'PROBLEM' OR r.status = 'OPEN')) END)
  SELECT (SELECT count(*) FROM (SELECT 1 FROM m LIMIT 1001) c),
         (SELECT coalesce(jsonb_agg(public.produce_admin_line(o) ORDER BY o.created_at DESC, o.id), '[]'::jsonb)
            FROM (SELECT m.id FROM m ORDER BY m.created_at DESC, m.id LIMIT v_limit OFFSET v_skip) k JOIN public.produce_orders o ON o.id = k.id)
    INTO v_total, v_rows;
  RETURN jsonb_build_object('rows', v_rows, 'total', least(v_total, 1000), 'more_than_total', v_total > 1000,
    'open_problems', (SELECT count(*) FROM public.produce_reports r WHERE r.status = 'OPEN'),
    'late_problems', (SELECT count(*) FROM public.produce_reports r WHERE r.status = 'OPEN' AND r.created_at < now() - interval '48 hours'),
    'can_answer', public.has_platform_module_edit('tenants'));
END
$function$;

/* States, districts and talukas in which something was booked, for the filters. */
CREATE OR REPLACE FUNCTION public.produce_admin_areas()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_platform_module('tenants') THEN RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('state', x.sale_state, 'district', x.sale_district, 'taluka', x.sale_taluka) ORDER BY x.sale_state, x.sale_district, x.sale_taluka), '[]'::jsonb)
            FROM (SELECT DISTINCT o.sale_state, o.sale_district, o.sale_taluka FROM public.produce_orders o WHERE o.sale_state IS NOT NULL) x);
END
$function$;

/* One booking with both people, their agreements, every step and the problems. Names and numbers are shown here, so each opening is written to admin_audit_logs. */
CREATE OR REPLACE FUNCTION public.produce_admin_booking(p_order_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_admin uuid := auth.uid();
  o       public.produce_orders%ROWTYPE;
BEGIN
  IF v_admin IS NULL OR NOT public.has_platform_module('tenants') THEN RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501'; END IF;
  SELECT * INTO o FROM public.produce_orders x WHERE x.id = p_order_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.admin_audit_logs (admin_id, action, details) VALUES (v_admin, 'produce_booking_opened', jsonb_build_object('booking_no', o.booking_no, 'order_id', o.id));
  RETURN public.produce_admin_line(o) || jsonb_build_object(
    'unit_price', o.unit_price, 'base_quantity', o.base_quantity, 'way', o.way, 'payment_method', o.payment_method, 'customer_place', o.customer_place, 'distance_km', o.distance_km,
    'can_answer', public.has_platform_module_edit('tenants'),
    'people', (SELECT jsonb_object_agg(s.side, jsonb_build_object('name', a.display_name, 'mobile', a.mobile_number, 'code', CASE WHEN s.side = 'FARMER' THEN regexp_replace(o.booking_no, '-[0-9]+$', '') END, 'active', a.status = 'ACTIVE',
                 'agreed', (SELECT jsonb_object_agg(g.kind, jsonb_build_object('agreed', g.agreed, 'version', g.version, 'language', g.language, 'at', g.created_at))
                              FROM (SELECT DISTINCT ON (z.kind) z.* FROM public.account_agreements z WHERE z.account_id = s.id AND z.role = s.side AND z.created_at <= o.created_at ORDER BY z.kind, z.created_at DESC) g),
                 'bookings', (SELECT count(*) FROM public.produce_orders x WHERE s.id = CASE WHEN s.side = 'FARMER' THEN x.farmer_id ELSE x.customer_id END),
                 'missed', (SELECT count(*) FROM public.produce_orders x WHERE s.id = CASE WHEN s.side = 'FARMER' THEN x.farmer_id ELSE x.customer_id END AND x.close_reason = CASE WHEN s.side = 'FARMER' THEN 'FARMER_CANNOT' ELSE 'NOT_CAME' END)))
                 FROM (VALUES ('FARMER', o.farmer_id), ('CUSTOMER', o.customer_id)) s(side, id) JOIN public.accounts a ON a.id = s.id),
    'events', coalesce((SELECT jsonb_agg(jsonb_build_object('at', e.at, 'who', e.who, 'what', e.what, 'detail', e.detail) ORDER BY e.id) FROM public.produce_order_events e WHERE e.order_id = o.id), '[]'::jsonb),
    'reports', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'side', r.side, 'reason', r.reason, 'status', r.status, 'answer', r.answer, 'answered_at', r.answered_at, 'created_at', r.created_at) ORDER BY r.created_at) FROM public.produce_reports r WHERE r.order_id = o.id), '[]'::jsonb));
END
$function$;

/* The office answers a problem, once. The person who reported reads it on the booking. */
CREATE OR REPLACE FUNCTION public.produce_admin_answer(p_report_id uuid, p_answer text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_admin  uuid := auth.uid();
  v_answer text := btrim(coalesce(p_answer, ''));
  r        public.produce_reports%ROWTYPE;
BEGIN
  IF v_admin IS NULL OR NOT public.has_platform_module_edit('tenants') THEN RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501'; END IF;
  IF length(v_answer) NOT BETWEEN 3 AND 1000 THEN RAISE EXCEPTION 'answer_required' USING ERRCODE = '22023'; END IF;
  SELECT * INTO r FROM public.produce_reports x WHERE x.id = p_report_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'problem_not_found' USING ERRCODE = 'P0002'; END IF;
  IF r.status <> 'OPEN' THEN RAISE EXCEPTION 'already_answered' USING ERRCODE = '22023'; END IF;
  UPDATE public.produce_reports SET status = 'ANSWERED', answer = v_answer, answered_at = now() WHERE id = r.id;
  INSERT INTO public.admin_audit_logs (admin_id, action, details) VALUES (v_admin, 'produce_problem_answered', jsonb_build_object('report_id', r.id, 'order_id', r.order_id, 'reason', r.reason));
  RETURN public.produce_admin_booking(r.order_id);
END
$function$;

-- ================================================================ 7. who may call what
DO $do$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
              'produce_order_events_keep','produce_next_token','produce_seller_code','produce_order_number','produce_sale_area','produce_order_booked','produce_order_log','produce_stall_log','produce_report_log','produce_order_card','produce_admin_line',
              'produce_order_record','produce_admin_bookings','produce_admin_areas','produce_admin_booking','produce_admin_answer')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
    IF f.proname = 'produce_order_record' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', f.sig);
    ELSIF f.proname IN ('produce_admin_bookings','produce_admin_areas','produce_admin_booking','produce_admin_answer') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
    END IF;
  END LOOP;
END
$do$;
NOTIFY pgrst, 'reload schema';
