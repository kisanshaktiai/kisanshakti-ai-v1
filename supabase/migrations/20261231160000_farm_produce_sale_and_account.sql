-- Farmers sell their own produce to customers near them, customers rate it, and the farmer gets one account book.
-- Target: shared project qfklkkzxemsbeniyugiz. Runs once or again with the same result. Deletes nothing.
-- Needs the live farm-services functions (farm_services_today, farm_service_rating_shown, farm_service_rating_input).
-- Works with and without 20261231090000 and 20261231150000. It changes no function that exists.
--
-- Part 1, the sale
--   * A farmer offers goods in his own measure (kilo, crate, sack, quintal, dozen, bunch ...). Crate, sack and box
--     have no fixed weight, so he says how many kilos one holds; the price per kilo is always known from that.
--   * Stock is kept in one base measure (kilo, piece or bunch). It goes down when he says yes to a customer, and comes
--     back when that order is cancelled, so the same goods cannot be promised twice.
--   * Goods ask "still there?" after some days and leave the customers' list by themselves when he does not answer.
-- Who sees what
--   * The three tables are closed: no browser role may read or write them. Everything goes through the functions
--     below, which know the person from the session token.
--   * A customer sees goods only inside his own saved area: crop, price, village and whole kilometres. No name, number,
--     land or exact place. The same person's own goods are left out.
--   * Name and number open to both only after the farmer's yes, and close again contact_days after the end.
--   * An order is visible to its farmer and its customer, to nobody else.
-- Both sides
--   * Goods given / got and money received / paid are said by each side. DONE needs both, or one side's word on both and
--     no answer from the other for done_no_answer_days. "I did not get it" puts the order back.
-- Ratings
--   * After the goods are got the customer gives stars to the goods and to the farmer; the farmer to the customer.
--     The existing rules stay: hidden until both rated or the blind days are over, no average below the minimum count.
--
-- Part 2, the account
--   * It uses the existing table financial_transactions, which the Analytics page already reads.
--   * Written by itself: money received for a sale (income), a finished service and a delivered shop order (expense).
--     He can correct or take out every line, and write his own (mandi sale, labour, inputs bought elsewhere).
--   * A line taken out stays in the table (voided_at) and is hidden from every reader by one policy.
--
-- Off switches: UPDATE public.system_config SET config_value = config_value || '{"enabled": false}' WHERE config_key = 'produce_market_policy';  (or 'farm_account_policy')

-- ================================================================ limits
INSERT INTO public.system_config (config_key, config_value, description)
VALUES
 ('produce_market_policy',
  '{"enabled": true, "currency": "INR", "max_live_items": 30, "max_new_items_per_day": 30, "max_open_orders": 10, "max_orders_per_day": 20, "answer_hours": 48, "horizon_days": 60, "list_limit": 100, "max_price": 9999999, "max_base_quantity": 1000000, "max_kg_per_unit": 200, "contact_days": 30, "done_no_answer_days": 3, "harvested_days": 180, "mandi_quintal_names": ["क्विंटल", "Quintal"], "ask_again_days": {"vegetables": 2, "fruits": 3, "cereals": 15, "pulses": 15, "oilseeds": 15, "default": 7}}'::jsonb,
  'Limits of farmers selling produce to customers.'),
 ('farm_account_policy',
  '{"enabled": true, "currency": "INR", "max_amount": 99999999, "max_entries_per_day": 100, "back_days": 1096, "entries_shown": 300, "product_components": {"fertilizer": "fertilizers", "pesticide": "pesticides", "fungicide": "pesticides", "herbicide": "pesticides", "insecticide": "pesticides", "seed": "seeds"}, "service_components": {"LAND_PREP": "machinery", "SOWING_PLANTING": "machinery", "NURSERY": "seeds", "IRRIGATION": "irrigation", "CROP_PROTECTION": "machinery", "INTERCULTURE": "labor", "HARVESTING": "machinery", "RESIDUE": "machinery", "TRANSPORT": "machinery", "LABOUR": "labor", "MACHINERY_HIRE": "machinery"}}'::jsonb,
  'Limits and categories of the farmer''s account book.')
ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value || public.system_config.config_value;

-- ================================================================ measures
CREATE TABLE IF NOT EXISTS public.produce_units (
  code          text PRIMARY KEY CHECK (code ~ '^[A-Z][A-Z_]{1,19}$'),
  label_en      text NOT NULL,
  base          text NOT NULL CHECK (base IN ('KG', 'PIECE', 'BUNCH')),
  base_per_unit numeric CHECK (base_per_unit IS NULL OR base_per_unit > 0),
  sort_order    integer NOT NULL DEFAULT 0,
  is_active     boolean NOT NULL DEFAULT true,
  -- a measure without a fixed size is always one that is weighed
  CONSTRAINT produce_units_asks_kilos CHECK (base_per_unit IS NOT NULL OR base = 'KG')
);
COMMENT ON COLUMN public.produce_units.base_per_unit IS 'How much of the base one unit holds. NULL: differs from farmer to farmer, so he is asked for the kilos.';
INSERT INTO public.produce_units (code, label_en, base, base_per_unit, sort_order) VALUES
  ('KG', 'Kilo', 'KG', 1, 1), ('CRATE', 'Crate', 'KG', NULL, 2), ('SACK', 'Sack', 'KG', NULL, 3), ('BOX', 'Box', 'KG', NULL, 4),
  ('QUINTAL', 'Quintal', 'KG', 100, 5), ('TONNE', 'Tonne', 'KG', 1000, 6),
  ('DOZEN', 'Dozen', 'PIECE', 12, 7), ('PIECE', 'Piece', 'PIECE', 1, 8), ('BUNCH', 'Bunch', 'BUNCH', 1, 9)
ON CONFLICT (code) DO NOTHING;

-- Which measures are offered first, for a crop group or for one crop (the crop wins). Data only: any crop can be changed here.
CREATE TABLE IF NOT EXISTS public.produce_sale_rules (
  scope      text NOT NULL CHECK (scope IN ('GROUP', 'CROP')),
  ref        text NOT NULL,
  units      text[] NOT NULL CHECK (cardinality(units) > 0),
  can_sell   boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, ref)
);
COMMENT ON TABLE public.produce_sale_rules IS 'ref is crop_groups.group_key or crops.value. A crop with no rule of its own uses its group''s.';
INSERT INTO public.produce_sale_rules (scope, ref, units, can_sell) VALUES
  ('GROUP', 'vegetables', '{KG,CRATE,SACK,QUINTAL}', true),
  ('GROUP', 'fruits',     '{KG,CRATE,BOX,DOZEN,PIECE}', true),
  ('GROUP', 'cereals',    '{KG,SACK,QUINTAL,TONNE}', true),
  ('GROUP', 'pulses',     '{KG,SACK,QUINTAL}', true),
  ('GROUP', 'oilseeds',   '{KG,SACK,QUINTAL}', true),
  ('GROUP', 'cash_crops', '{QUINTAL,TONNE,KG}', false)
ON CONFLICT (scope, ref) DO NOTHING;
INSERT INTO public.produce_sale_rules (scope, ref, units)
SELECT 'CROP', c.value, r.units
  FROM (VALUES
    ('{BUNCH,KG}'::text[],        '{coriander_veg,fenugreek,spinach}'::text[]),
    ('{KG,BUNCH,SACK}',           '{radish,drumstick}'),
    ('{PIECE,KG,CRATE,QUINTAL}',  '{cabbage,cauliflower,pumpkin,bottle_gourd,ash_gourd,lettuce,broccoli}'),
    ('{PIECE,DOZEN,KG,SACK}',     '{sweet_corn}'),
    ('{DOZEN,KG,CRATE,QUINTAL}',  '{banana}'),
    ('{DOZEN,BOX,KG,CRATE}',      '{mango}'),
    ('{KG,DOZEN,CRATE,SACK}',     '{orange,sweet_lime,lemon}'),
    ('{PIECE,KG,QUINTAL,TONNE}',  '{watermelon,muskmelon,papaya,pineapple,jackfruit}'),
    ('{KG,BOX,CRATE}',            '{grapes,strawberry,fig}')) AS r(units, crops)
  JOIN public.crops c ON c.value = ANY (r.crops)
ON CONFLICT (scope, ref) DO NOTHING;

-- ================================================================ goods and orders
CREATE TABLE IF NOT EXISTS public.produce_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id     uuid NOT NULL REFERENCES public.farmers(id),
  tenant_id     uuid NOT NULL,
  crop_id       uuid NOT NULL REFERENCES public.crops(id),
  land_id       uuid REFERENCES public.lands(id),
  village_id    uuid REFERENCES public.villages(id),
  place_name    text NOT NULL CHECK (char_length(place_name) BETWEEN 1 AND 120),
  -- the village, or the land's place rounded to about a kilometre; used only to measure distance
  lat           numeric NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon           numeric NOT NULL CHECK (lon BETWEEN -180 AND 180),
  unit_code     text NOT NULL REFERENCES public.produce_units(code) ON UPDATE CASCADE,
  base_per_unit numeric NOT NULL CHECK (base_per_unit > 0),
  stock_base    numeric(14,3) NOT NULL CHECK (stock_base >= 0),
  price         numeric(12,2) NOT NULL CHECK (price > 0),
  currency      text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  sells_loose   boolean NOT NULL DEFAULT false,
  ready_on      date NOT NULL,
  pickup        boolean NOT NULL,
  delivery      boolean NOT NULL,
  status        text NOT NULL DEFAULT 'LIVE' CHECK (status IN ('LIVE', 'PAUSED', 'ENDED')),
  confirmed_at  timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT produce_items_some_way CHECK (pickup OR delivery)
);
CREATE INDEX IF NOT EXISTS produce_items_farmer_idx ON public.produce_items (farmer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS produce_items_place_idx  ON public.produce_items (lat, lon) WHERE status = 'LIVE';
COMMENT ON COLUMN public.produce_items.stock_base IS 'What can still be promised, in the base of the measure. Goods of an accepted order are already taken off.';
COMMENT ON COLUMN public.produce_items.confirmed_at IS 'When the farmer last said the goods are there.';

CREATE TABLE IF NOT EXISTS public.produce_orders (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id           uuid NOT NULL REFERENCES public.produce_items(id),
  farmer_id         uuid NOT NULL REFERENCES public.farmers(id),
  customer_id       uuid NOT NULL REFERENCES public.accounts(id),
  crop_id           uuid NOT NULL REFERENCES public.crops(id),
  unit_code         text NOT NULL REFERENCES public.produce_units(code) ON UPDATE CASCADE,
  quantity          numeric(12,3) NOT NULL CHECK (quantity > 0),
  base_quantity     numeric(14,3) NOT NULL CHECK (base_quantity > 0),
  unit_price        numeric(12,4) NOT NULL CHECK (unit_price > 0),
  amount            numeric(12,2) NOT NULL CHECK (amount > 0),
  currency          text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  way               text NOT NULL CHECK (way IN ('PICKUP', 'DELIVERY')),
  needed_on         date NOT NULL,
  customer_place    text,
  distance_km       integer,
  status            text NOT NULL DEFAULT 'ASKED' CHECK (status IN ('ASKED', 'ACCEPTED', 'DONE', 'DECLINED', 'CANCELLED')),
  accepted_at       timestamptz,
  farmer_given_at   timestamptz,
  customer_got_at   timestamptz,
  customer_not_got_at timestamptz,
  farmer_paid_at    timestamptz,
  customer_paid_at  timestamptz,
  payment_method    text REFERENCES public.provider_payment_methods(code) ON UPDATE CASCADE,
  done_at           timestamptz,
  closed_by         text CHECK (closed_by IS NULL OR closed_by IN ('FARMER', 'CUSTOMER')),
  closed_at         timestamptz,
  goods_rating      smallint CHECK (goods_rating IS NULL OR goods_rating BETWEEN 1 AND 5),
  goods_tags        text[] NOT NULL DEFAULT '{}',
  farmer_rating     smallint CHECK (farmer_rating IS NULL OR farmer_rating BETWEEN 1 AND 5),
  customer_rated_at timestamptz,
  customer_rating   smallint CHECK (customer_rating IS NULL OR customer_rating BETWEEN 1 AND 5),
  customer_tags     text[] NOT NULL DEFAULT '{}',
  farmer_rated_at   timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT produce_orders_two_people CHECK (farmer_id <> customer_id)
);
CREATE INDEX IF NOT EXISTS produce_orders_farmer_idx   ON public.produce_orders (farmer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS produce_orders_customer_idx ON public.produce_orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS produce_orders_item_idx     ON public.produce_orders (item_id);
COMMENT ON COLUMN public.produce_orders.farmer_rating IS 'Stars the customer gave the farmer.';
COMMENT ON COLUMN public.produce_orders.customer_rating IS 'Stars the farmer gave the customer.';

-- Closed: only the functions below touch these tables.
ALTER TABLE public.produce_units      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produce_sale_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produce_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produce_orders     ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.produce_units, public.produce_sale_rules, public.produce_items, public.produce_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.produce_units, public.produce_sale_rules, public.produce_items, public.produce_orders TO service_role;

-- ================================================================ picture words of the new ratings
ALTER TABLE public.service_rating_tags DROP CONSTRAINT IF EXISTS service_rating_tags_direction_check;
ALTER TABLE public.service_rating_tags ADD CONSTRAINT service_rating_tags_direction_check
  CHECK (direction IN ('FARMER_TO_PROVIDER', 'PROVIDER_TO_FARMER', 'CUSTOMER_TO_GOODS', 'FARMER_TO_CUSTOMER'));
INSERT INTO public.service_rating_tags (direction, code, label_en, sort_order) VALUES
  ('CUSTOMER_TO_GOODS',  'FRESH',         'Fresh',            1),
  ('CUSTOMER_TO_GOODS',  'RIGHT_WEIGHT',  'Right weight',     2),
  ('CUSTOMER_TO_GOODS',  'GOOD_QUALITY',  'Good quality',     3),
  ('CUSTOMER_TO_GOODS',  'FAIR_RATE',     'Fair rate',        4),
  ('FARMER_TO_CUSTOMER', 'PAID_ON_TIME',  'Paid on time',     1),
  ('FARMER_TO_CUSTOMER', 'CAME_ON_TIME',  'Came on time',     2),
  ('FARMER_TO_CUSTOMER', 'POLITE',        'Polite',           3)
ON CONFLICT (direction, code) DO NOTHING;

-- ================================================================ inside helpers
CREATE OR REPLACE FUNCTION public.produce_policy()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v jsonb;
BEGIN
  SELECT config_value INTO v FROM public.system_config WHERE config_key = 'produce_market_policy';
  IF v IS NULL OR coalesce((v ->> 'enabled')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'SALE_DISABLED'; END IF;
  RETURN v;
END
$function$;

/* The farmer of this session. */
CREATE OR REPLACE FUNCTION public.produce_farmer()
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v uuid;
BEGIN
  PERFORM public.produce_policy();
  SELECT c.farmer_id INTO v FROM public.verified_session_context() c;
  IF v IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  RETURN v;
END
$function$;

/* The customer of this session: the account must be in its customer workspace. */
CREATE OR REPLACE FUNCTION public.produce_customer()
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v record;
BEGIN
  PERFORM public.produce_policy();
  SELECT * INTO v FROM public.verified_account_context();
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  IF v.active_role IS DISTINCT FROM 'CUSTOMER' THEN RAISE EXCEPTION 'CUSTOMER_ROLE_NOT_ACTIVE'; END IF;
  RETURN v.account_id;
END
$function$;

/* A number as typed: above zero, inside the limit, three decimals at most. */
CREATE OR REPLACE FUNCTION public.produce_number(p_text text, p_max numeric, p_code text, p_scale integer DEFAULT 3)
 RETURNS numeric LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v numeric;
BEGIN
  BEGIN
    v := round(p_text::numeric, p_scale);
  EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
    RAISE EXCEPTION USING message = p_code;
  END;
  IF v IS NULL OR v = 'NaN'::numeric OR v <= 0 OR v > p_max THEN RAISE EXCEPTION USING message = p_code; END IF;
  RETURN v;
END
$function$;

/* The rule of a crop: its own, else its group's. Nothing for a crop that has neither or is not in use. */
CREATE OR REPLACE FUNCTION public.produce_rule(p_crop_id uuid)
 RETURNS TABLE(group_key text, units text[], can_sell boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT g.group_key, coalesce(own.units, grp.units), coalesce(own.can_sell, true) AND coalesce(grp.can_sell, own.can_sell, false)
    FROM public.crops c
    LEFT JOIN public.crop_groups g ON g.id = c.crop_group_id
    LEFT JOIN public.produce_sale_rules own ON own.scope = 'CROP'  AND own.ref = c.value
    LEFT JOIN public.produce_sale_rules grp ON grp.scope = 'GROUP' AND grp.ref = g.group_key
   WHERE c.id = p_crop_id AND c.is_active AND coalesce(own.units, grp.units) IS NOT NULL
$function$;

CREATE OR REPLACE FUNCTION public.produce_ask_days(p_crop_id uuid)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce(d ->> (SELECT r.group_key FROM public.produce_rule(p_crop_id) r), d ->> 'default', '7')::integer
    FROM (SELECT public.produce_policy() -> 'ask_again_days' AS d) x
$function$;

/* Stars that may be shown for the goods of one item, or of all goods of a farmer. */
CREATE OR REPLACE FUNCTION public.produce_score(p_farmer_id uuid, p_item_id uuid DEFAULT NULL)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
           'rating_count', s.n, 'rating_average', CASE WHEN s.n >= (SELECT min_count FROM public.farm_service_rating_rule()) THEN s.a END,
           'farmer_average', CASE WHEN s.n >= (SELECT min_count FROM public.farm_service_rating_rule()) THEN s.f END, 'sold', s.sold)
    FROM (SELECT count(*) FILTER (WHERE x.shown) AS n, round(avg(x.goods_rating) FILTER (WHERE x.shown), 1) AS a,
                 round(avg(x.farmer_rating) FILTER (WHERE x.shown), 1) AS f, count(*) FILTER (WHERE x.status = 'DONE') AS sold
            FROM (SELECT o.goods_rating, o.farmer_rating, o.status, public.farm_service_rating_shown(o.customer_rated_at, o.farmer_rated_at) AS shown
                    FROM public.produce_orders o WHERE o.farmer_id = p_farmer_id AND (p_item_id IS NULL OR o.item_id = p_item_id)) x) s
$function$;

CREATE OR REPLACE FUNCTION public.produce_customer_score(p_customer_id uuid)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('rating_count', s.n, 'rating_average', CASE WHEN s.n >= (SELECT min_count FROM public.farm_service_rating_rule()) THEN s.a END, 'bought', s.bought)
    FROM (SELECT count(*) FILTER (WHERE x.shown) AS n, round(avg(x.customer_rating) FILTER (WHERE x.shown), 1) AS a, count(*) FILTER (WHERE x.status = 'DONE') AS bought
            FROM (SELECT o.customer_rating, o.status, public.farm_service_rating_shown(o.farmer_rated_at, o.customer_rated_at) AS shown
                    FROM public.produce_orders o WHERE o.customer_id = p_customer_id) x) s
$function$;

/* One order as one side may see it. Name, number and the way to the place only between yes and contact_days after the end. */
CREATE OR REPLACE FUNCTION public.produce_order_card(o public.produce_orders, p_side text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
           'id', o.id, 'item_id', o.item_id, 'crop_id', o.crop_id, 'unit_code', o.unit_code, 'quantity', o.quantity,
           'base', u.base, 'base_quantity', o.base_quantity, 'unit_price', o.unit_price, 'amount', o.amount, 'currency', o.currency,
           'way', o.way, 'needed_on', o.needed_on, 'status', o.status, 'created_at', o.created_at,
           'expired', o.status = 'ASKED' AND x.late, 'distance_km', o.distance_km,
           'place', CASE WHEN p_side = 'FARMER' THEN o.customer_place ELSE i.place_name END,
           'farmer_given_at', o.farmer_given_at, 'customer_got_at', o.customer_got_at, 'customer_not_got_at', o.customer_not_got_at,
           'farmer_paid_at', o.farmer_paid_at, 'customer_paid_at', o.customer_paid_at, 'payment_method', o.payment_method,
           'done_at', o.done_at, 'closed_by', o.closed_by)
      || CASE WHEN x.open THEN jsonb_build_object('name', a.display_name, 'mobile', a.mobile_number) ELSE '{}'::jsonb END
      || CASE WHEN x.open AND p_side = 'CUSTOMER' AND o.way = 'PICKUP' AND o.status = 'ACCEPTED'
              THEN jsonb_build_object('lat', coalesce(l.center_lat, i.lat), 'lon', coalesce(l.center_lon, i.lon)) ELSE '{}'::jsonb END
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
    JOIN public.accounts a ON a.id = CASE WHEN p_side = 'FARMER' THEN o.customer_id ELSE o.farmer_id END
    CROSS JOIN LATERAL (SELECT
      o.created_at < now() - make_interval(hours => (public.produce_policy() ->> 'answer_hours')::integer) AS late,
      o.status = 'ACCEPTED' OR (o.status = 'DONE' AND o.done_at > now() - make_interval(days => (public.produce_policy() ->> 'contact_days')::integer)) AS open) x
   WHERE i.id = o.item_id
$function$;

/* One item as its own farmer sees it. */
CREATE OR REPLACE FUNCTION public.produce_item_card(i public.produce_items)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'id', i.id, 'crop_id', i.crop_id, 'unit_code', i.unit_code, 'base', u.base, 'base_per_unit', i.base_per_unit,
    'left', round(i.stock_base / i.base_per_unit, 2),
    'total', round((i.stock_base + coalesce((SELECT sum(o.base_quantity) FROM public.produce_orders o WHERE o.item_id = i.id AND o.status IN ('ACCEPTED', 'DONE')), 0)) / i.base_per_unit, 2),
    'price', i.price, 'currency', i.currency, 'sells_loose', i.sells_loose, 'ready_on', i.ready_on, 'pickup', i.pickup, 'delivery', i.delivery,
    'status', i.status, 'place', i.place_name, 'created_at', i.created_at,
    'asks', i.status = 'LIVE' AND i.stock_base > 0 AND i.confirmed_at < now() - make_interval(days => public.produce_ask_days(i.crop_id)),
    'shown', i.status = 'LIVE' AND i.stock_base > 0 AND i.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(i.crop_id)),
    'score', public.produce_score(i.farmer_id, i.id))
    FROM public.produce_units u WHERE u.code = i.unit_code
$function$;

/* Ends orders where one side said both things (goods and money) and the other has not answered for some days. */
CREATE OR REPLACE FUNCTION public.produce_close_silent(p_farmer_id uuid, p_customer_id uuid)
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  UPDATE public.produce_orders o SET status = 'DONE', done_at = now(), updated_at = now()
    FROM (SELECT now() - make_interval(days => (public.produce_policy() ->> 'done_no_answer_days')::integer) AS before) x
   WHERE (o.farmer_id = p_farmer_id OR o.customer_id = p_customer_id) AND o.status = 'ACCEPTED'
     AND ((o.farmer_given_at IS NOT NULL AND o.farmer_paid_at IS NOT NULL AND greatest(o.farmer_given_at, o.farmer_paid_at) < x.before)
       OR (o.customer_got_at IS NOT NULL AND o.customer_paid_at IS NOT NULL AND greatest(o.customer_got_at, o.customer_paid_at) < x.before))
$function$;

/* DONE as soon as all four words are there. */
CREATE OR REPLACE FUNCTION public.produce_try_finish(p_order_id uuid)
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  UPDATE public.produce_orders SET status = 'DONE', done_at = now(), updated_at = now()
   WHERE id = p_order_id AND status = 'ACCEPTED' AND farmer_given_at IS NOT NULL AND customer_got_at IS NOT NULL
     AND farmer_paid_at IS NOT NULL AND customer_paid_at IS NOT NULL
$function$;

/* A payment method of the catalogue; credit is not a way to pay. */
CREATE OR REPLACE FUNCTION public.produce_payment_method(p_code text)
 RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF nullif(p_code, '') IS NULL THEN RETURN NULL; END IF;
  IF p_code LIKE 'CREDIT%' OR NOT EXISTS (SELECT 1 FROM public.provider_payment_methods m WHERE m.code = p_code AND m.is_active) THEN
    RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END IF;
  RETURN p_code;
END
$function$;

-- ================================================================ the farmer sells
/* What can be sold and in which measures, his own crops, and the places he can sell from. */
CREATE OR REPLACE FUNCTION public.produce_catalogue()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
BEGIN
  RETURN jsonb_build_object(
    'currency', v_pol ->> 'currency', 'max_kg_per_unit', (v_pol ->> 'max_kg_per_unit')::numeric, 'horizon_days', (v_pol ->> 'horizon_days')::integer,
    -- how the mandi feed writes "quintal"; a rate in any other unit is not compared
    'mandi_quintal_names', coalesce(v_pol -> 'mandi_quintal_names', '[]'::jsonb),
    'units', (SELECT jsonb_agg(jsonb_build_object('code', u.code, 'label_en', u.label_en, 'base', u.base, 'base_per_unit', u.base_per_unit) ORDER BY u.sort_order)
                FROM public.produce_units u WHERE u.is_active),
    'crops', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'group', r.group_key, 'units', to_jsonb(r.units)) ORDER BY g.display_order, c.display_order, c.value)
                FROM public.crops c JOIN public.crop_groups g ON g.id = c.crop_group_id
                CROSS JOIN LATERAL public.produce_rule(c.id) r WHERE c.is_active AND r.can_sell), '[]'::jsonb),
    'mine', coalesce((SELECT jsonb_agg(jsonb_build_object('crop_id', m.crop_id, 'land_id', m.land_id, 'land_name', m.land_name, 'harvested', m.harvested) ORDER BY m.harvested DESC, m.at DESC)
                FROM (SELECT DISTINCT ON (s.crop_id) s.crop_id, s.land_id, l.name AS land_name, s.status <> 'open' AS harvested, coalesce(s.harvest_date, s.sowing_date, s.created_at::date) AS at
                        FROM public.land_crop_season s
                        JOIN public.lands l ON l.id = s.land_id AND l.farmer_id = v_farmer AND l.deleted_at IS NULL
                        CROSS JOIN LATERAL public.produce_rule(s.crop_id) r
                       WHERE s.farmer_id = v_farmer AND r.can_sell
                         AND (s.status = 'open' OR (s.harvest_confirmed AND s.harvest_date > public.farm_services_today() - (v_pol ->> 'harvested_days')::integer))
                       ORDER BY s.crop_id, (s.status = 'open'), s.harvest_date DESC NULLS LAST) m), '[]'::jsonb),
    'places', coalesce((SELECT jsonb_agg(jsonb_build_object('land_id', l.id, 'land_name', l.name, 'village', public.produce_land_place(l.id)) ORDER BY l.created_at)
                FROM public.lands l WHERE l.farmer_id = v_farmer AND l.deleted_at IS NULL AND coalesce(l.is_active, true)
                 AND l.center_lat IS NOT NULL AND l.center_lon IS NOT NULL AND public.produce_land_place(l.id) IS NOT NULL), '[]'::jsonb));
END
$function$;

/* The village a land lies in, as a name; nothing when the land has none written. */
CREATE OR REPLACE FUNCTION public.produce_land_place(p_land_id uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce(v.name, CASE WHEN btrim(coalesce(l.village, '')) !~ '^[-\s]*$' THEN left(btrim(l.village), 120) END)
    FROM public.lands l LEFT JOIN public.villages v ON v.id = l.village_id WHERE l.id = p_land_id
$function$;

/* His goods and his customers' orders. */
CREATE OR REPLACE FUNCTION public.produce_my_sale()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_farmer uuid := public.produce_farmer();
BEGIN
  PERFORM public.produce_close_silent(v_farmer, NULL);
  RETURN jsonb_build_object(
    'currency', public.produce_policy() ->> 'currency',
    'score',  public.produce_score(v_farmer),
    'items',  coalesce((SELECT jsonb_agg(public.produce_item_card(i) ORDER BY i.created_at DESC) FROM public.produce_items i WHERE i.farmer_id = v_farmer AND i.status <> 'ENDED'), '[]'::jsonb),
    'orders', coalesce((SELECT jsonb_agg(public.produce_order_card(o, 'FARMER') ORDER BY o.created_at DESC)
                          FROM (SELECT * FROM public.produce_orders x WHERE x.farmer_id = v_farmer ORDER BY x.created_at DESC LIMIT 100) o), '[]'::jsonb));
END
$function$;

/* Puts goods on sale. The id is made on the phone, so a tap sent twice makes one item. */
CREATE OR REPLACE FUNCTION public.produce_item_add(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
  v_unit   public.produce_units%ROWTYPE;
  v_rule   record;
  i        public.produce_items%ROWTYPE;
  l        record;
  v        record;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('produce_sale:' || v_farmer::text, 0));
  BEGIN
    i.id := (p ->> 'id')::uuid; i.crop_id := (p ->> 'crop_id')::uuid; i.land_id := nullif(p ->> 'land_id', '')::uuid;
    i.village_id := nullif(p ->> 'village_id', '')::uuid; i.ready_on := (p ->> 'ready_on')::date;
    i.sells_loose := coalesce((p ->> 'sells_loose')::boolean, false); i.pickup := coalesce((p ->> 'pickup')::boolean, false); i.delivery := coalesce((p ->> 'delivery')::boolean, false);
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END;
  IF i.id IS NULL OR NOT (i.pickup OR i.delivery) THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  IF EXISTS (SELECT 1 FROM public.produce_items x WHERE x.id = i.id) THEN
    IF EXISTS (SELECT 1 FROM public.produce_items x WHERE x.id = i.id AND x.farmer_id = v_farmer) THEN RETURN public.produce_my_sale(); END IF;
    RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END IF;

  SELECT * INTO v_rule FROM public.produce_rule(i.crop_id);
  IF NOT FOUND OR NOT v_rule.can_sell THEN RAISE EXCEPTION 'SALE_CROP_NOT_ALLOWED'; END IF;
  SELECT * INTO v_unit FROM public.produce_units u WHERE u.code = p ->> 'unit_code' AND u.is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_UNIT_INVALID'; END IF;
  i.base_per_unit := coalesce(v_unit.base_per_unit, public.produce_number(p ->> 'kg_per_unit', (v_pol ->> 'max_kg_per_unit')::numeric, 'SALE_WEIGHT_INVALID'));
  i.stock_base := round(public.produce_number(p ->> 'quantity', (v_pol ->> 'max_base_quantity')::numeric, 'SALE_QUANTITY_INVALID') * i.base_per_unit, 3);
  IF i.stock_base > (v_pol ->> 'max_base_quantity')::numeric OR (v_unit.base <> 'KG' AND i.stock_base <> trunc(i.stock_base)) THEN RAISE EXCEPTION 'SALE_QUANTITY_INVALID'; END IF;
  i.price := public.produce_number(p ->> 'price', (v_pol ->> 'max_price')::numeric, 'SALE_PRICE_INVALID', 2);
  -- loose only when there is something smaller than the unit, and its price does not round to nothing
  i.sells_loose := i.sells_loose AND i.base_per_unit > 1 AND round(i.price / i.base_per_unit, 2) > 0;
  IF i.ready_on IS NULL OR i.ready_on < public.farm_services_today() OR i.ready_on > public.farm_services_today() + (v_pol ->> 'horizon_days')::integer THEN RAISE EXCEPTION 'SALE_DATE_INVALID'; END IF;

  -- where from: the land he chose, else a village he chose
  IF i.land_id IS NOT NULL THEN
    SELECT x.village_id, x.center_lat, x.center_lon, public.produce_land_place(x.id) AS place INTO l
      FROM public.lands x WHERE x.id = i.land_id AND x.farmer_id = v_farmer AND x.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'SALE_PLACE_NEEDED'; END IF;
    IF i.village_id IS NULL THEN i.village_id := l.village_id; END IF;
    i.place_name := l.place; i.lat := round(l.center_lat, 2); i.lon := round(l.center_lon, 2);
  END IF;
  IF i.village_id IS NOT NULL THEN
    SELECT x.name, x.center_lat, x.center_lon INTO v FROM public.villages x WHERE x.id = i.village_id;
    IF FOUND THEN i.place_name := v.name; i.lat := coalesce(v.center_lat, i.lat); i.lon := coalesce(v.center_lon, i.lon); END IF;
  END IF;
  IF i.place_name IS NULL OR i.lat IS NULL OR i.lon IS NULL THEN RAISE EXCEPTION 'SALE_PLACE_NEEDED'; END IF;

  IF (SELECT count(*) FROM public.produce_items x WHERE x.farmer_id = v_farmer AND x.status <> 'ENDED') >= (v_pol ->> 'max_live_items')::integer
     OR (SELECT count(*) FROM public.produce_items x WHERE x.farmer_id = v_farmer AND x.created_at > now() - interval '1 day') >= (v_pol ->> 'max_new_items_per_day')::integer THEN
    RAISE EXCEPTION 'SALE_LIMIT_REACHED';
  END IF;
  INSERT INTO public.produce_items (id, farmer_id, tenant_id, crop_id, land_id, village_id, place_name, lat, lon, unit_code, base_per_unit, stock_base, price, currency, sells_loose, ready_on, pickup, delivery)
  VALUES (i.id, v_farmer, (SELECT f.tenant_id FROM public.farmers f WHERE f.id = v_farmer), i.crop_id, i.land_id, i.village_id, left(i.place_name, 120), i.lat, i.lon, v_unit.code, i.base_per_unit, i.stock_base, i.price,
          v_pol ->> 'currency', i.sells_loose, i.ready_on, i.pickup, i.delivery);
  RETURN public.produce_my_sale();
END
$function$;

/* Changes one thing on his own goods: STILL_HERE, STOCK, PRICE, PAUSE, RESUME, END. A running order keeps its price. */
CREATE OR REPLACE FUNCTION public.produce_item_change(p_item_id uuid, p_change text, p_value text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
  i        public.produce_items%ROWTYPE;
  v_base   text;
BEGIN
  SELECT * INTO i FROM public.produce_items WHERE id = p_item_id AND farmer_id = v_farmer AND status <> 'ENDED' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_ITEM_NOT_FOUND'; END IF;
  SELECT u.base INTO v_base FROM public.produce_units u WHERE u.code = i.unit_code;
  CASE p_change
    WHEN 'STILL_HERE' THEN i.confirmed_at := now();
    WHEN 'STOCK' THEN
      IF btrim(coalesce(p_value, '')) ~ '^0+(\.0*)?$' THEN i.stock_base := 0;
      ELSE i.stock_base := round(public.produce_number(p_value, (v_pol ->> 'max_base_quantity')::numeric, 'SALE_QUANTITY_INVALID') * i.base_per_unit, 3);
      END IF;
      IF i.stock_base > (v_pol ->> 'max_base_quantity')::numeric OR (v_base <> 'KG' AND i.stock_base <> trunc(i.stock_base)) THEN RAISE EXCEPTION 'SALE_QUANTITY_INVALID'; END IF;
      i.confirmed_at := now();
    WHEN 'PRICE' THEN
      i.price := public.produce_number(p_value, (v_pol ->> 'max_price')::numeric, 'SALE_PRICE_INVALID', 2);
      i.sells_loose := i.sells_loose AND round(i.price / i.base_per_unit, 2) > 0; i.confirmed_at := now();
    WHEN 'PAUSE'  THEN i.status := 'PAUSED';
    WHEN 'RESUME' THEN i.status := 'LIVE'; i.confirmed_at := now();
    WHEN 'END'    THEN
      IF EXISTS (SELECT 1 FROM public.produce_orders o WHERE o.item_id = i.id AND o.status = 'ACCEPTED') THEN RAISE EXCEPTION 'SALE_ORDER_RUNNING'; END IF;
      i.status := 'ENDED';
    ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END CASE;
  UPDATE public.produce_items SET status = i.status, stock_base = i.stock_base, price = i.price, sells_loose = i.sells_loose, confirmed_at = i.confirmed_at, updated_at = now() WHERE id = i.id;
  RETURN public.produce_my_sale();
END
$function$;

/* The farmer's word on an order: YES, NO, GIVEN, PAID (money received), CANCEL, RATE. */
CREATE OR REPLACE FUNCTION public.produce_order_farmer(p_order_id uuid, p_step text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
  o        public.produce_orders%ROWTYPE;
  i        public.produce_items%ROWTYPE;
  v_rate   record;
  v_method text;
BEGIN
  -- the goods are locked before the order, in every function, so two people cannot block each other
  SELECT x.* INTO i FROM public.produce_items x WHERE x.id = (SELECT y.item_id FROM public.produce_orders y WHERE y.id = p_order_id AND y.farmer_id = v_farmer) FOR UPDATE;
  SELECT * INTO o FROM public.produce_orders WHERE id = p_order_id AND farmer_id = v_farmer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_ORDER_NOT_FOUND'; END IF;
  CASE p_step
    WHEN 'YES' THEN
      IF o.status <> 'ASKED' OR o.created_at < now() - make_interval(hours => (v_pol ->> 'answer_hours')::integer) THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      IF i.stock_base < o.base_quantity THEN RAISE EXCEPTION 'SALE_STOCK_SHORT'; END IF;
      UPDATE public.produce_items SET stock_base = stock_base - o.base_quantity, updated_at = now() WHERE id = i.id;
      UPDATE public.produce_orders SET status = 'ACCEPTED', accepted_at = now(), updated_at = now() WHERE id = o.id;
    WHEN 'NO' THEN
      IF o.status <> 'ASKED' THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_orders SET status = 'DECLINED', closed_by = 'FARMER', closed_at = now(), updated_at = now() WHERE id = o.id;
    WHEN 'CANCEL' THEN
      IF o.status <> 'ACCEPTED' OR o.farmer_given_at IS NOT NULL OR o.customer_got_at IS NOT NULL OR o.farmer_paid_at IS NOT NULL OR o.customer_paid_at IS NOT NULL THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_items SET stock_base = stock_base + o.base_quantity, updated_at = now() WHERE id = i.id;
      UPDATE public.produce_orders SET status = 'CANCELLED', closed_by = 'FARMER', closed_at = now(), updated_at = now() WHERE id = o.id;
    WHEN 'GIVEN' THEN
      IF o.status <> 'ACCEPTED' THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_orders SET farmer_given_at = coalesce(farmer_given_at, now()), customer_not_got_at = NULL, updated_at = now() WHERE id = o.id;
      PERFORM public.produce_try_finish(o.id);
    WHEN 'PAID' THEN
      IF o.status NOT IN ('ACCEPTED', 'DONE') THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      IF o.farmer_paid_at IS NULL THEN
        v_method := public.produce_payment_method(p ->> 'payment_method');
        UPDATE public.produce_orders SET farmer_paid_at = now(), payment_method = v_method, updated_at = now() WHERE id = o.id;
        INSERT INTO public.financial_transactions (farmer_id, tenant_id, transaction_type, category, amount, currency, transaction_date, land_id, crop_name, payment_method, entry_source, source_kind, source_id)
        VALUES (o.farmer_id, i.tenant_id, 'income', 'produce_sale', o.amount, o.currency, public.farm_services_today(), i.land_id, (SELECT c.value FROM public.crops c WHERE c.id = o.crop_id), v_method, 'harvest_sale', 'PRODUCE_ORDER', o.id)
        ON CONFLICT (farmer_id, source_kind, source_id) WHERE source_id IS NOT NULL DO NOTHING;
        PERFORM public.produce_try_finish(o.id);
      END IF;
    WHEN 'RATE' THEN
      IF o.farmer_rated_at IS NOT NULL OR NOT (o.status = 'DONE' OR (o.status = 'ACCEPTED' AND o.farmer_given_at IS NOT NULL)) THEN RAISE EXCEPTION 'SALE_RATING_CLOSED'; END IF;
      SELECT * INTO v_rate FROM public.farm_service_rating_input(p, 'FARMER_TO_CUSTOMER');
      UPDATE public.produce_orders SET customer_rating = v_rate.stars, customer_tags = v_rate.tags, farmer_rated_at = now(), updated_at = now() WHERE id = o.id;
    ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END CASE;
  RETURN public.produce_my_sale();
END
$function$;

-- ================================================================ the customer buys
/* Goods inside the customer's saved area. Village and whole kilometres only; no farmer is named. */
CREATE OR REPLACE FUNCTION public.produce_near()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me    uuid  := public.produce_customer();
  v_pol   jsonb := public.produce_policy();
  v_reach record;
BEGIN
  SELECT r.radius_km, v.center_lat AS lat, v.center_lon AS lon INTO v_reach
    FROM public.account_reach_settings r JOIN public.villages v ON v.id = r.base_village_id
   WHERE r.account_id = v_me AND r.role = 'CUSTOMER' AND v.center_lat IS NOT NULL AND v.center_lon IS NOT NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('is_set', false, 'items', '[]'::jsonb); END IF;
  RETURN jsonb_build_object('is_set', true, 'horizon_days', (v_pol ->> 'horizon_days')::integer, 'items', coalesce((
    SELECT jsonb_agg(jsonb_build_object(
             'id', x.id, 'crop_id', x.crop_id, 'group', (SELECT r.group_key FROM public.produce_rule(x.crop_id) r), 'unit_code', x.unit_code, 'base', u.base, 'base_per_unit', x.base_per_unit,
             'left', floor(x.stock_base / x.base_per_unit * 100) / 100, 'stock_base', x.stock_base, 'price', x.price, 'currency', x.currency, 'sells_loose', x.sells_loose, 'ready_on', x.ready_on,
             'pickup', x.pickup, 'delivery', x.delivery, 'place', x.place_name, 'distance_km', greatest(1, ceil(x.d))::integer,
             'score', public.produce_score(x.farmer_id, x.id), 'farmer_score', public.produce_score(x.farmer_id)) ORDER BY x.d, x.created_at DESC)
      FROM (SELECT i.*, public.geo_distance_km(i.lat, i.lon, v_reach.lat, v_reach.lon) AS d
              FROM public.produce_items i
              JOIN public.farmers f  ON f.id = i.farmer_id AND f.is_active
              JOIN public.accounts a ON a.id = i.farmer_id AND a.status = 'ACTIVE'
             WHERE i.status = 'LIVE' AND i.farmer_id <> v_me
               AND i.lat BETWEEN v_reach.lat - v_reach.radius_km / 110.0 AND v_reach.lat + v_reach.radius_km / 110.0
               AND public.geo_distance_km(i.lat, i.lon, v_reach.lat, v_reach.lon) <= v_reach.radius_km
               -- something that can be ordered is left: one unit, or anything at all when sold loose
               AND i.stock_base >= CASE WHEN i.sells_loose THEN 1 ELSE i.base_per_unit END
               AND i.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(i.crop_id))
             ORDER BY d LIMIT (v_pol ->> 'list_limit')::integer) x
      JOIN public.produce_units u ON u.code = x.unit_code), '[]'::jsonb));
END
$function$;

CREATE OR REPLACE FUNCTION public.produce_my_orders()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_me uuid := public.produce_customer();
BEGIN
  PERFORM public.produce_close_silent(NULL, v_me);
  RETURN jsonb_build_object('orders', coalesce((
    SELECT jsonb_agg(public.produce_order_card(o, 'CUSTOMER') ORDER BY o.created_at DESC)
      FROM (SELECT * FROM public.produce_orders x WHERE x.customer_id = v_me ORDER BY x.created_at DESC LIMIT 100) o), '[]'::jsonb));
END
$function$;

/* Asks the farmer for goods: {id, item_id, loose, quantity, way, needed_on, seen_price}. The price is the server's. */
CREATE OR REPLACE FUNCTION public.produce_order_create(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me    uuid  := public.produce_customer();
  v_pol   jsonb := public.produce_policy();
  i       public.produce_items%ROWTYPE;
  o       public.produce_orders%ROWTYPE;
  v_reach record;
  v_loose boolean;
  v_base  text;
  v_km    numeric;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('produce_buy:' || v_me::text, 0));
  BEGIN
    o.id := (p ->> 'id')::uuid; o.item_id := (p ->> 'item_id')::uuid; o.needed_on := (p ->> 'needed_on')::date; v_loose := coalesce((p ->> 'loose')::boolean, false);
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END;
  IF o.id IS NULL OR o.item_id IS NULL OR o.needed_on IS NULL OR coalesce(p ->> 'way', '') NOT IN ('PICKUP', 'DELIVERY') THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  o.way := p ->> 'way';
  IF EXISTS (SELECT 1 FROM public.produce_orders x WHERE x.id = o.id) THEN
    IF EXISTS (SELECT 1 FROM public.produce_orders x WHERE x.id = o.id AND x.customer_id = v_me) THEN RETURN public.produce_my_orders(); END IF;
    RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END IF;

  SELECT r.radius_km, v.name, v.center_lat AS lat, v.center_lon AS lon INTO v_reach
    FROM public.account_reach_settings r JOIN public.villages v ON v.id = r.base_village_id WHERE r.account_id = v_me AND r.role = 'CUSTOMER';
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_AREA_NEEDED'; END IF;
  SELECT x.* INTO i FROM public.produce_items x
    JOIN public.farmers f ON f.id = x.farmer_id AND f.is_active JOIN public.accounts a ON a.id = x.farmer_id AND a.status = 'ACTIVE'
   WHERE x.id = o.item_id AND x.status = 'LIVE' AND x.farmer_id <> v_me
     AND x.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(x.crop_id));
  v_km := public.geo_distance_km(i.lat, i.lon, v_reach.lat, v_reach.lon);
  -- goods outside his area answer the same as goods that do not exist
  IF i.id IS NULL OR v_km IS NULL OR v_km > v_reach.radius_km THEN RAISE EXCEPTION 'SALE_ITEM_NOT_FOUND'; END IF;
  IF (o.way = 'PICKUP' AND NOT i.pickup) OR (o.way = 'DELIVERY' AND NOT i.delivery) OR (v_loose AND NOT i.sells_loose) THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  IF o.needed_on < greatest(i.ready_on, public.farm_services_today()) OR o.needed_on > public.farm_services_today() + (v_pol ->> 'horizon_days')::integer THEN RAISE EXCEPTION 'SALE_DATE_INVALID'; END IF;

  SELECT u.base INTO v_base FROM public.produce_units u WHERE u.code = i.unit_code;
  o.quantity := public.produce_number(p ->> 'quantity', (v_pol ->> 'max_base_quantity')::numeric, 'SALE_QUANTITY_INVALID');
  IF v_loose THEN
    SELECT u.code INTO o.unit_code FROM public.produce_units u WHERE u.base = v_base AND u.base_per_unit = 1 AND u.is_active;
    o.base_quantity := o.quantity; o.unit_price := round(i.price / i.base_per_unit, 2);
  ELSE
    o.unit_code := i.unit_code; o.base_quantity := round(o.quantity * i.base_per_unit, 3); o.unit_price := i.price;
  END IF;
  -- whole crates, sacks, dozens and bunches; only kilos may be half
  IF o.quantity <> trunc(o.quantity) AND NOT (v_base = 'KG' AND (v_loose OR i.unit_code IN (SELECT u.code FROM public.produce_units u WHERE u.base = 'KG' AND u.base_per_unit IS NOT NULL))) THEN RAISE EXCEPTION 'SALE_QUANTITY_INVALID'; END IF;
  IF o.base_quantity > i.stock_base THEN RAISE EXCEPTION 'SALE_STOCK_SHORT'; END IF;
  -- he agreed to the price on his screen; if the farmer changed it meanwhile, he is asked again
  IF p ? 'seen_price' AND public.produce_number(p ->> 'seen_price', 9999999999, 'SALE_INPUT_INVALID', 2) <> round(o.unit_price, 2) THEN RAISE EXCEPTION 'SALE_PRICE_CHANGED'; END IF;
  o.amount := round(o.quantity * o.unit_price, 2);
  IF o.amount <= 0 THEN RAISE EXCEPTION 'SALE_QUANTITY_INVALID'; END IF;

  IF (SELECT count(*) FROM public.produce_orders x WHERE x.customer_id = v_me AND (x.status = 'ACCEPTED' OR (x.status = 'ASKED' AND x.created_at > now() - make_interval(hours => (v_pol ->> 'answer_hours')::integer)))) >= (v_pol ->> 'max_open_orders')::integer
     OR (SELECT count(*) FROM public.produce_orders x WHERE x.customer_id = v_me AND x.created_at > now() - interval '1 day') >= (v_pol ->> 'max_orders_per_day')::integer
     OR EXISTS (SELECT 1 FROM public.produce_orders x WHERE x.customer_id = v_me AND x.item_id = i.id AND x.status = 'ASKED' AND x.created_at > now() - make_interval(hours => (v_pol ->> 'answer_hours')::integer)) THEN
    RAISE EXCEPTION 'SALE_LIMIT_REACHED';
  END IF;
  INSERT INTO public.produce_orders (id, item_id, farmer_id, customer_id, crop_id, unit_code, quantity, base_quantity, unit_price, amount, currency, way, needed_on, customer_place, distance_km)
  VALUES (o.id, i.id, i.farmer_id, v_me, i.crop_id, o.unit_code, o.quantity, o.base_quantity, o.unit_price, o.amount, i.currency, o.way, o.needed_on, v_reach.name, greatest(1, ceil(v_km))::integer);
  RETURN public.produce_my_orders();
END
$function$;

/* The customer's word on his order: GOT, NOT_GOT, PAID, CANCEL, RATE {stars, tags, farmer_stars}. */
CREATE OR REPLACE FUNCTION public.produce_order_customer(p_order_id uuid, p_step text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me   uuid := public.produce_customer();
  o      public.produce_orders%ROWTYPE;
  v_rate record;
  v_far  record;
BEGIN
  PERFORM 1 FROM public.produce_items x WHERE x.id = (SELECT y.item_id FROM public.produce_orders y WHERE y.id = p_order_id AND y.customer_id = v_me) FOR UPDATE;
  SELECT * INTO o FROM public.produce_orders WHERE id = p_order_id AND customer_id = v_me FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_ORDER_NOT_FOUND'; END IF;
  CASE p_step
    WHEN 'CANCEL' THEN
      IF o.status = 'ACCEPTED' AND o.farmer_given_at IS NULL AND o.customer_got_at IS NULL AND o.farmer_paid_at IS NULL AND o.customer_paid_at IS NULL THEN
        UPDATE public.produce_items SET stock_base = stock_base + o.base_quantity, updated_at = now() WHERE id = o.item_id;
      ELSIF o.status <> 'ASKED' THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED';
      END IF;
      UPDATE public.produce_orders SET status = 'CANCELLED', closed_by = 'CUSTOMER', closed_at = now(), updated_at = now() WHERE id = o.id;
    WHEN 'GOT' THEN
      IF o.status <> 'ACCEPTED' THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_orders SET customer_got_at = coalesce(customer_got_at, now()), customer_not_got_at = NULL, updated_at = now() WHERE id = o.id;
      PERFORM public.produce_try_finish(o.id);
    WHEN 'NOT_GOT' THEN
      IF o.status <> 'ACCEPTED' OR o.farmer_given_at IS NULL OR o.customer_got_at IS NOT NULL THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_orders SET farmer_given_at = NULL, customer_not_got_at = now(), updated_at = now() WHERE id = o.id;
    WHEN 'PAID' THEN
      IF o.status <> 'ACCEPTED' THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_orders SET customer_paid_at = coalesce(customer_paid_at, now()), updated_at = now() WHERE id = o.id;
      PERFORM public.produce_try_finish(o.id);
    WHEN 'RATE' THEN
      IF o.customer_rated_at IS NOT NULL OR NOT (o.status = 'DONE' OR (o.status = 'ACCEPTED' AND o.customer_got_at IS NOT NULL)) THEN RAISE EXCEPTION 'SALE_RATING_CLOSED'; END IF;
      SELECT * INTO v_rate FROM public.farm_service_rating_input(p, 'CUSTOMER_TO_GOODS');
      SELECT * INTO v_far  FROM public.farm_service_rating_input(jsonb_build_object('stars', p -> 'farmer_stars'), 'CUSTOMER_TO_GOODS');
      UPDATE public.produce_orders SET goods_rating = v_rate.stars, goods_tags = v_rate.tags, farmer_rating = v_far.stars, customer_rated_at = now(), updated_at = now() WHERE id = o.id;
    ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END CASE;
  RETURN public.produce_my_orders();
END
$function$;

-- ================================================================ the farmer's account book
ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS source_kind text,
  ADD COLUMN IF NOT EXISTS source_id   uuid,
  ADD COLUMN IF NOT EXISTS voided_at   timestamptz;
COMMENT ON COLUMN public.financial_transactions.source_id IS 'The order or job this line came from (see source_kind); each is written once.';
COMMENT ON COLUMN public.financial_transactions.voided_at IS 'The farmer took the line out of his account. The row stays; readers must leave it out.';
CREATE UNIQUE INDEX IF NOT EXISTS financial_transactions_source_key ON public.financial_transactions (farmer_id, source_kind, source_id) WHERE source_id IS NOT NULL;
ALTER TABLE public.financial_transactions DROP CONSTRAINT IF EXISTS financial_transactions_entry_source_check;
ALTER TABLE public.financial_transactions ADD CONSTRAINT financial_transactions_entry_source_check
  CHECK (entry_source IN ('farmer_confirmed', 'farmer_corrected', 'farmer_added', 'harvest_sale', 'app_service', 'app_order'));
ALTER TABLE public.financial_transactions DROP CONSTRAINT IF EXISTS financial_transactions_source_shape;
ALTER TABLE public.financial_transactions ADD CONSTRAINT financial_transactions_source_shape
  CHECK ((source_kind IS NULL AND source_id IS NULL) OR (source_kind IN ('PRODUCE_ORDER', 'SERVICE_REQUEST', 'SHOP_ORDER') AND source_id IS NOT NULL));
-- Restrictive rules are added to every existing rule of this table. The service key passes by them, so the
-- Analytics server function (lands-api) leaves taken-out lines out by itself.
DROP POLICY IF EXISTS ft_voided_hidden ON public.financial_transactions;
CREATE POLICY ft_voided_hidden ON public.financial_transactions AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (voided_at IS NULL);
-- A farmer's money is read and written by that farmer only, whatever wider rule the table has or gets later.
DROP POLICY IF EXISTS ft_owner_only ON public.financial_transactions;
CREATE POLICY ft_owner_only ON public.financial_transactions AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (farmer_id = public.get_current_farmer_id() OR farmer_id = auth.uid())
  WITH CHECK (farmer_id = public.get_current_farmer_id() OR farmer_id = auth.uid());

CREATE OR REPLACE FUNCTION public.farm_account_policy()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v jsonb;
BEGIN
  SELECT config_value INTO v FROM public.system_config WHERE config_key = 'farm_account_policy';
  IF v IS NULL OR coalesce((v ->> 'enabled')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'ACCOUNT_DISABLED'; END IF;
  RETURN v;
END
$function$;

CREATE OR REPLACE FUNCTION public.farm_account_farmer()
 RETURNS TABLE(farmer_id uuid, tenant_id uuid) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.farm_account_policy();
  SELECT c.farmer_id, c.tenant_id INTO farmer_id, tenant_id FROM public.verified_session_context() c;
  IF farmer_id IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  RETURN NEXT;
END
$function$;

/* What a finished job cost: the amount in the provider's credit book when there is one, else quantity x agreed rate when both are in the same unit. */
CREATE OR REPLACE FUNCTION public.farm_account_service_amount(r public.service_requests)
 RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v numeric;
BEGIN
  IF to_regclass('public.provider_credit_entries') IS NOT NULL THEN
    EXECUTE $q$SELECT e.amount FROM public.provider_credit_entries e WHERE e.request_id = $1 AND e.kind = 'WORK' AND e.status = 'ACTIVE' LIMIT 1$q$ INTO v USING r.id;
  END IF;
  IF v IS NULL AND r.agreed_rate > 0 AND r.agreed_unit = r.quantity_unit THEN v := round(r.agreed_rate * r.quantity, 2); END IF;
  RETURN nullif(v, 0);
END
$function$;

/* Writes finished services and delivered shop orders that are not in the book yet. Each is written once; a line he took out stays out. */
CREATE OR REPLACE FUNCTION public.farm_account_sync(p_farmer_id uuid, p_tenant_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_pol jsonb := public.farm_account_policy();
BEGIN
  INSERT INTO public.financial_transactions (farmer_id, tenant_id, transaction_type, category, component_code, amount, currency, transaction_date, land_id, entry_source, source_kind, source_id)
  SELECT p_farmer_id, p_tenant_id, 'expense', m.component_code, m.component_code, x.amount, r.currency, least(r.agreed_date, r.done_at::date), r.land_id, 'app_service', 'SERVICE_REQUEST', r.id
    FROM public.service_requests r
    CROSS JOIN LATERAL (SELECT public.farm_account_service_amount(r) AS amount) x
    JOIN public.expense_component_master m ON m.component_code = coalesce(v_pol -> 'service_components' ->> r.family_code, 'other')
   WHERE r.farmer_id = p_farmer_id AND r.status = 'DONE' AND x.amount IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.financial_transactions t WHERE t.farmer_id = p_farmer_id AND t.source_kind = 'SERVICE_REQUEST' AND t.source_id = r.id)
  ON CONFLICT (farmer_id, source_kind, source_id) WHERE source_id IS NOT NULL DO NOTHING;
  -- the provider wrote the real amount later: the line follows it, unless the farmer already corrected it himself
  UPDATE public.financial_transactions t SET amount = x.amount
    FROM public.service_requests r CROSS JOIN LATERAL (SELECT public.farm_account_service_amount(r) AS amount) x
   WHERE t.farmer_id = p_farmer_id AND t.source_kind = 'SERVICE_REQUEST' AND t.source_id = r.id AND t.entry_source = 'app_service' AND x.amount IS NOT NULL AND x.amount <> t.amount;

  INSERT INTO public.financial_transactions (farmer_id, tenant_id, transaction_type, category, component_code, amount, currency, description, transaction_date, payment_method, entry_source, source_kind, source_id)
  SELECT p_farmer_id, p_tenant_id, 'expense', m.component_code, m.component_code, s.total_amount, v_pol ->> 'currency', left(n.names, 200),
         coalesce(s.delivered_at, s.updated_at, s.created_at)::date, NULL, 'app_order', 'SHOP_ORDER', s.id
    FROM public.sales_orders s
    LEFT JOIN LATERAL (SELECT string_agg(li.product_name, ', ' ORDER BY li.line_total DESC) AS names, (array_agg(pr.product_type ORDER BY li.line_total DESC))[1] AS kind
                         FROM public.sales_order_items li LEFT JOIN public.products pr ON pr.id = li.product_id WHERE li.order_id = s.id) n ON true
    JOIN public.expense_component_master m ON m.component_code = coalesce(v_pol -> 'product_components' ->> lower(n.kind), 'other')
   WHERE s.farmer_id = p_farmer_id AND s.tenant_id = p_tenant_id AND s.order_status = 'delivered' AND s.total_amount > 0
     AND NOT EXISTS (SELECT 1 FROM public.financial_transactions t WHERE t.farmer_id = p_farmer_id AND t.source_kind = 'SHOP_ORDER' AND t.source_id = s.id)
  ON CONFLICT (farmer_id, source_kind, source_id) WHERE source_id IS NOT NULL DO NOTHING;
END
$function$;

/* The account between two days: totals, by kind, by field, the lines, jobs whose price is not known, and money to come. */
CREATE OR REPLACE FUNCTION public.farm_account_book(p_from date, p_to date)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me  record;
  v_pol jsonb := public.farm_account_policy();
BEGIN
  SELECT * INTO v_me FROM public.farm_account_farmer();
  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN RAISE EXCEPTION 'ACCOUNT_DATE_INVALID'; END IF;
  PERFORM public.farm_account_sync(v_me.farmer_id, v_me.tenant_id);
  RETURN (
    WITH t AS (SELECT x.* FROM public.financial_transactions x
                WHERE x.farmer_id = v_me.farmer_id AND x.voided_at IS NULL AND x.currency = v_pol ->> 'currency' AND x.transaction_date BETWEEN p_from AND p_to)
    SELECT jsonb_build_object(
      'currency', v_pol ->> 'currency', 'from', p_from, 'to', p_to,
      'income',  (SELECT coalesce(sum(amount), 0) FROM t WHERE transaction_type = 'income'),
      'expense', (SELECT coalesce(sum(amount), 0) FROM t WHERE transaction_type = 'expense'),
      'kinds', coalesce((SELECT jsonb_agg(jsonb_build_object('type', k.transaction_type, 'category', k.category, 'amount', k.amount) ORDER BY k.amount DESC)
                           FROM (SELECT transaction_type, category, sum(amount) AS amount FROM t GROUP BY 1, 2) k), '[]'::jsonb),
      'lands', coalesce((SELECT jsonb_agg(jsonb_build_object('land_id', g.land_id, 'name', l.name, 'income', g.income, 'expense', g.expense) ORDER BY l.name NULLS LAST)
                           FROM (SELECT land_id, coalesce(sum(amount) FILTER (WHERE transaction_type = 'income'), 0) AS income, coalesce(sum(amount) FILTER (WHERE transaction_type = 'expense'), 0) AS expense FROM t GROUP BY 1) g
                           LEFT JOIN public.lands l ON l.id = g.land_id AND l.farmer_id = v_me.farmer_id), '[]'::jsonb),
      'entries', coalesce((SELECT jsonb_agg(e.line ORDER BY e.d DESC, e.c DESC)
                           FROM (SELECT t.transaction_date AS d, t.created_at AS c, jsonb_build_object('id', t.id, 'type', t.transaction_type, 'category', t.category, 'amount', t.amount, 'date', t.transaction_date,
                                          'land_id', t.land_id, 'crop_name', t.crop_name, 'note', t.description, 'payment_method', t.payment_method, 'entry_source', t.entry_source, 'source_kind', t.source_kind,
                                          'service_code', r.category_code, 'service_family', r.family_code) AS line
                                   FROM t LEFT JOIN public.service_requests r ON t.source_kind = 'SERVICE_REQUEST' AND r.id = t.source_id AND r.farmer_id = v_me.farmer_id
                                  ORDER BY t.transaction_date DESC, t.created_at DESC LIMIT (v_pol ->> 'entries_shown')::integer) e), '[]'::jsonb),
      'unpriced', coalesce((SELECT jsonb_agg(jsonb_build_object('request_id', r.id, 'family_code', r.family_code, 'category_code', r.category_code, 'date', coalesce(r.agreed_date, r.done_at::date), 'land_id', r.land_id, 'provider', sp.public_name) ORDER BY r.done_at DESC)
                           FROM public.service_requests r LEFT JOIN public.service_provider_profiles sp ON sp.account_id = r.provider_account_id
                          WHERE r.farmer_id = v_me.farmer_id AND r.status = 'DONE' AND public.farm_account_service_amount(r) IS NULL
                            AND NOT EXISTS (SELECT 1 FROM public.financial_transactions x WHERE x.farmer_id = v_me.farmer_id AND x.source_kind = 'SERVICE_REQUEST' AND x.source_id = r.id)), '[]'::jsonb),
      'to_come', (SELECT coalesce(sum(o.amount), 0) FROM public.produce_orders o WHERE o.farmer_id = v_me.farmer_id AND o.status = 'ACCEPTED' AND o.farmer_given_at IS NOT NULL AND o.farmer_paid_at IS NULL)));
END
$function$;

/* Writes a line of his own, prices a finished job (request_id), or corrects a line that is there. */
CREATE OR REPLACE FUNCTION public.farm_account_save(p jsonb)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me     record;
  v_pol    jsonb := public.farm_account_policy();
  v_id     uuid;
  v_land   uuid;
  v_req    uuid;
  v_day    date;
  v_amount numeric;
  v_type   text;
  v_cat    text;
  v_method text;
  v_old    public.financial_transactions%ROWTYPE;
  r        public.service_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_me FROM public.farm_account_farmer();
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'ACCOUNT_INPUT_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('farm_account:' || v_me.farmer_id::text, 0));
  BEGIN
    v_id := (p ->> 'id')::uuid; v_land := nullif(p ->> 'land_id', '')::uuid; v_req := nullif(p ->> 'request_id', '')::uuid; v_day := (p ->> 'date')::date;
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN RAISE EXCEPTION 'ACCOUNT_INPUT_INVALID';
  END;
  v_amount := public.produce_number(p ->> 'amount', (v_pol ->> 'max_amount')::numeric, 'ACCOUNT_AMOUNT_INVALID', 2);
  IF v_id IS NULL THEN RAISE EXCEPTION 'ACCOUNT_INPUT_INVALID'; END IF;
  IF v_day IS NULL OR v_day > public.farm_services_today() OR v_day < public.farm_services_today() - (v_pol ->> 'back_days')::integer THEN RAISE EXCEPTION 'ACCOUNT_DATE_INVALID'; END IF;
  IF char_length(coalesce(p ->> 'note', '')) > 120 THEN RAISE EXCEPTION 'ACCOUNT_INPUT_INVALID'; END IF;
  IF v_land IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.lands l WHERE l.id = v_land AND l.farmer_id = v_me.farmer_id) THEN RAISE EXCEPTION 'ACCOUNT_INPUT_INVALID'; END IF;
  v_method := public.produce_payment_method(p ->> 'payment_method');

  SELECT * INTO v_old FROM public.financial_transactions WHERE id = v_id FOR UPDATE;
  IF FOUND THEN
    IF v_old.farmer_id <> v_me.farmer_id OR v_old.voided_at IS NOT NULL THEN RAISE EXCEPTION 'ACCOUNT_ENTRY_NOT_FOUND'; END IF;
    IF v_old.source_kind = 'PRODUCE_ORDER' THEN RAISE EXCEPTION 'ACCOUNT_ENTRY_LOCKED'; END IF;
    v_type := v_old.transaction_type;
  ELSE
    v_type := CASE WHEN v_req IS NOT NULL THEN 'expense' ELSE p ->> 'type' END;
  END IF;
  v_cat := coalesce(p ->> 'category', v_old.category);
  IF v_type = 'expense' THEN
    IF v_cat IS NULL AND v_req IS NOT NULL THEN SELECT coalesce(v_pol -> 'service_components' ->> x.family_code, 'other') INTO v_cat FROM public.service_requests x WHERE x.id = v_req; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.expense_component_master m WHERE m.component_code = v_cat AND m.is_active) THEN RAISE EXCEPTION 'ACCOUNT_INPUT_INVALID'; END IF;
  ELSIF v_type = 'income' THEN
    IF coalesce(v_cat, '') NOT IN ('produce_sale', 'other_income') THEN RAISE EXCEPTION 'ACCOUNT_INPUT_INVALID'; END IF;
  ELSE RAISE EXCEPTION 'ACCOUNT_INPUT_INVALID';
  END IF;

  IF v_old.id IS NOT NULL THEN
    UPDATE public.financial_transactions
       SET amount = v_amount, category = v_cat, component_code = CASE WHEN v_type = 'expense' THEN v_cat END, transaction_date = v_day,
           land_id = CASE WHEN p ? 'land_id' THEN v_land ELSE land_id END, description = CASE WHEN p ? 'note' THEN nullif(btrim(p ->> 'note'), '') ELSE description END,
           payment_method = CASE WHEN p ? 'payment_method' THEN v_method ELSE payment_method END,
           entry_source = CASE WHEN source_id IS NOT NULL THEN 'farmer_corrected' ELSE entry_source END
     WHERE id = v_id;
    RETURN true;
  END IF;
  IF (SELECT count(*) FROM public.financial_transactions x WHERE x.farmer_id = v_me.farmer_id AND x.entry_source = 'farmer_added' AND x.created_at > now() - interval '1 day') >= (v_pol ->> 'max_entries_per_day')::integer THEN
    RAISE EXCEPTION 'ACCOUNT_LIMIT_REACHED';
  END IF;
  IF v_req IS NOT NULL THEN
    SELECT * INTO r FROM public.service_requests x WHERE x.id = v_req AND x.farmer_id = v_me.farmer_id AND x.status = 'DONE';
    IF NOT FOUND THEN RAISE EXCEPTION 'ACCOUNT_ENTRY_NOT_FOUND'; END IF;
    v_land := r.land_id;
  END IF;
  INSERT INTO public.financial_transactions (id, farmer_id, tenant_id, transaction_type, category, component_code, amount, currency, description, transaction_date, land_id, crop_name, payment_method, entry_source, source_kind, source_id)
  VALUES (v_id, v_me.farmer_id, v_me.tenant_id, v_type, v_cat, CASE WHEN v_type = 'expense' THEN v_cat END, v_amount, v_pol ->> 'currency', nullif(btrim(p ->> 'note'), ''), v_day, v_land,
          (SELECT c.value FROM public.crops c WHERE c.id::text = p ->> 'crop_id'), v_method,
          CASE WHEN v_req IS NOT NULL THEN 'farmer_confirmed' ELSE 'farmer_added' END, CASE WHEN v_req IS NOT NULL THEN 'SERVICE_REQUEST' END, v_req)
  ON CONFLICT (farmer_id, source_kind, source_id) WHERE source_id IS NOT NULL DO NOTHING;
  RETURN true;
END
$function$;

/* Takes a line out of the account, or puts it back. The row is never deleted. */
CREATE OR REPLACE FUNCTION public.farm_account_take_out(p_entry_id uuid, p_out boolean)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_me record;
BEGIN
  SELECT * INTO v_me FROM public.farm_account_farmer();
  UPDATE public.financial_transactions SET voided_at = CASE WHEN p_out THEN coalesce(voided_at, now()) END WHERE id = p_entry_id AND farmer_id = v_me.farmer_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ACCOUNT_ENTRY_NOT_FOUND'; END IF;
  RETURN true;
END
$function$;

-- ================================================================ who may call what
DO $do$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
              'produce_policy','produce_farmer','produce_customer','produce_number','produce_rule','produce_ask_days','produce_score','produce_customer_score','produce_order_card','produce_item_card',
              'produce_close_silent','produce_try_finish','produce_payment_method','produce_land_place','farm_account_policy','farm_account_farmer','farm_account_service_amount','farm_account_sync',
              'produce_catalogue','produce_my_sale','produce_item_add','produce_item_change','produce_order_farmer','produce_near','produce_my_orders','produce_order_create','produce_order_customer',
              'farm_account_book','farm_account_save','farm_account_take_out')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
    IF f.proname IN ('produce_catalogue','produce_my_sale','produce_item_add','produce_item_change','produce_order_farmer','produce_near','produce_my_orders','produce_order_create','produce_order_customer',
                     'farm_account_book','farm_account_save','farm_account_take_out') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', f.sig);
    END IF;
  END LOOP;
END
$do$;
NOTIFY pgrst, 'reload schema';
