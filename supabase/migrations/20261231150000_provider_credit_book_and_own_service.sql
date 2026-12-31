-- The provider's credit book (who owes him, who paid), the farmer's view of it, and "my work is not in the list".
-- Target: shared project qfklkkzxemsbeniyugiz. Runs once or again with the same result. Deletes nothing.
-- Works with and without 20261231090000 (both sides confirm the finished work); it changes no function that exists.
--
-- What the book is
--   * A person: a farmer who was booked through the app, or anyone the provider writes down himself.
--   * An entry: WORK (work done, money to come) or PAYMENT (money received). The balance is WORK minus PAYMENT.
--   * Nothing is erased. A wrong entry is cancelled and stays in the book, struck out.
-- Who sees it
--   * The provider sees only his own book.
--   * A farmer sees only what is written on his own account, and only with a provider who has had a job booked with
--     him in the app. A person the provider merely wrote down is told nothing and is not looked up.
--   * No other provider, customer or farmer sees any of it. It changes no stars and no farmer score.
-- Both sides
--   * The farmer can say "right" or "wrong" to each entry, and can write "I paid"; that counts only after the
--     provider's yes. A payment the farmer has said yes to, or wrote himself, cannot be cancelled by the provider.
-- There is no interest, no fee and no money movement here: it is a notebook.
-- Off switch: UPDATE public.system_config SET config_value = config_value || '{"enabled": false}' WHERE config_key = 'provider_credit_policy';

-- ---------------------------------------------------------------- work that is not in the catalogue
ALTER TABLE public.service_categories ADD COLUMN IF NOT EXISTS is_other boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.service_categories.is_other IS 'The "other work" row of a family: the provider names the work himself. Not offered when a farmer asks everyone for work.';

INSERT INTO public.service_categories (code, parent_code, label_en, sort_order, is_other)
SELECT 'OTHER_' || f.code, f.code, 'Other work', 9000, true
  FROM public.service_categories f
 WHERE f.parent_code IS NULL AND f.is_active
ON CONFLICT (code) DO NOTHING;

-- ---------------------------------------------------------------- limits
INSERT INTO public.system_config (config_key, config_value, description)
VALUES ('provider_credit_policy',
        '{"enabled": true, "currency": "INR", "max_people": 500, "max_entries_per_day": 200, "max_amount": 9999999, "max_waiting_claims": 3, "unwritten_job_days": 90, "contact_days": 30, "entries_shown": 200, "dial_code": "91"}'::jsonb,
        'Limits of the provider''s credit book.')
ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value || public.system_config.config_value;

-- ---------------------------------------------------------------- tables
CREATE TABLE IF NOT EXISTS public.provider_credit_people (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id   uuid NOT NULL REFERENCES public.service_provider_profiles(account_id) ON UPDATE CASCADE,
  farmer_id    uuid REFERENCES public.farmers(id) ON DELETE SET NULL,
  name         text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  mobile       text CHECK (mobile IS NULL OR mobile ~ '^[0-9]{10}$'),
  village      text CHECK (village IS NULL OR char_length(village) <= 80),
  promise_on   date,
  reminded_at  timestamptz,
  is_hidden    boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS provider_credit_people_farmer_key ON public.provider_credit_people (account_id, farmer_id) WHERE farmer_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS provider_credit_people_mobile_key ON public.provider_credit_people (account_id, mobile) WHERE mobile IS NOT NULL;
CREATE INDEX IF NOT EXISTS provider_credit_people_of_farmer_idx ON public.provider_credit_people (farmer_id) WHERE farmer_id IS NOT NULL;
COMMENT ON TABLE public.provider_credit_people IS 'People in a provider''s credit book. farmer_id only when a job was booked between the two in the app.';
COMMENT ON COLUMN public.provider_credit_people.mobile IS 'Typed by the provider. The number of an app farmer is not copied here; it is read from his account while money is due.';

CREATE TABLE IF NOT EXISTS public.provider_credit_entries (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id          uuid NOT NULL REFERENCES public.provider_credit_people(id),
  account_id         uuid NOT NULL REFERENCES public.service_provider_profiles(account_id) ON UPDATE CASCADE,
  kind               text NOT NULL CHECK (kind IN ('WORK', 'PAYMENT')),
  amount             numeric(12,2) NOT NULL CHECK (amount > 0),
  entry_on           date NOT NULL,
  title              text CHECK (title IS NULL OR char_length(title) <= 120),
  category_code      text REFERENCES public.service_categories(code) ON UPDATE CASCADE,
  quantity           numeric CHECK (quantity IS NULL OR quantity > 0),
  quantity_unit      text REFERENCES public.pricing_units(code) ON UPDATE CASCADE,
  request_id         uuid REFERENCES public.service_requests(id),
  payment_method     text REFERENCES public.provider_payment_methods(code) ON UPDATE CASCADE,
  written_by         text NOT NULL DEFAULT 'PROVIDER' CHECK (written_by IN ('PROVIDER', 'FARMER')),
  status             text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'WAITING', 'CANCELLED', 'REFUSED')),
  farmer_answer      text CHECK (farmer_answer IS NULL OR farmer_answer IN ('YES', 'NO')),
  farmer_answered_at timestamptz,
  decided_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT provider_credit_entries_claim_shape CHECK (written_by = 'PROVIDER' OR kind = 'PAYMENT'),
  CONSTRAINT provider_credit_entries_method_shape CHECK (payment_method IS NULL OR kind = 'PAYMENT')
);
CREATE INDEX IF NOT EXISTS provider_credit_entries_person_idx ON public.provider_credit_entries (person_id, entry_on DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS provider_credit_entries_account_idx ON public.provider_credit_entries (account_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS provider_credit_entries_job_key ON public.provider_credit_entries (request_id) WHERE kind = 'WORK' AND status = 'ACTIVE' AND request_id IS NOT NULL;
COMMENT ON TABLE public.provider_credit_entries IS 'Lines of the credit book. WAITING is a payment the farmer wrote and the provider has not answered; only ACTIVE lines count.';

ALTER TABLE public.provider_credit_people  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_credit_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.provider_credit_people, public.provider_credit_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.provider_credit_people, public.provider_credit_entries TO service_role;

-- ---------------------------------------------------------------- inside helpers
CREATE OR REPLACE FUNCTION public.provider_credit_policy()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v jsonb;
BEGIN
  SELECT config_value INTO v FROM public.system_config WHERE config_key = 'provider_credit_policy';
  IF v IS NULL OR coalesce((v ->> 'enabled')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'CREDIT_DISABLED'; END IF;
  RETURN v;
END
$function$;

/* The provider of this session, with a business profile, while the book is switched on. */
CREATE OR REPLACE FUNCTION public.provider_credit_account()
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_account uuid;
BEGIN
  PERFORM public.provider_credit_policy();
  SELECT s.account_id INTO v_account FROM public.provider_session_account() s;
  IF NOT EXISTS (SELECT 1 FROM public.service_provider_profiles p WHERE p.account_id = v_account) THEN
    RAISE EXCEPTION 'PROVIDER_PROFILE_MISSING';
  END IF;
  RETURN v_account;
END
$function$;

CREATE OR REPLACE FUNCTION public.provider_credit_balance(p_person_id uuid)
 RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce(sum(CASE WHEN kind = 'WORK' THEN amount ELSE -amount END), 0)
    FROM public.provider_credit_entries WHERE person_id = p_person_id AND status = 'ACTIVE'
$function$;

/* An amount as typed: a number above zero with two decimals at most, inside the limit. */
CREATE OR REPLACE FUNCTION public.provider_credit_amount(p_text text, p_zero_ok boolean DEFAULT false)
 RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v numeric;
BEGIN
  BEGIN
    v := round(p_text::numeric, 2);
  EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
    RAISE EXCEPTION 'CREDIT_AMOUNT_INVALID';
  END;
  IF v IS NULL OR v = 'NaN'::numeric OR v < 0 OR (v = 0 AND NOT p_zero_ok)
     OR v > (public.provider_credit_policy() ->> 'max_amount')::numeric THEN
    RAISE EXCEPTION 'CREDIT_AMOUNT_INVALID';
  END IF;
  RETURN v;
END
$function$;

/* A payment method the catalogue has; credit is not a way to pay. */
CREATE OR REPLACE FUNCTION public.provider_credit_method(p_code text)
 RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF nullif(p_code, '') IS NULL THEN RETURN NULL; END IF;
  IF p_code LIKE 'CREDIT%' OR NOT EXISTS (SELECT 1 FROM public.provider_payment_methods m WHERE m.code = p_code AND m.is_active) THEN
    RAISE EXCEPTION 'CREDIT_INPUT_INVALID';
  END IF;
  RETURN p_code;
END
$function$;

/* The number to show: typed by the provider, or the app farmer's own while money is due or shortly after the last line. */
CREATE OR REPLACE FUNCTION public.provider_credit_mobile(p public.provider_credit_people)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce(p.mobile, CASE WHEN p.farmer_id IS NOT NULL AND (
           public.provider_credit_balance(p.id) > 0
           OR EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.person_id = p.id AND e.status IN ('ACTIVE', 'WAITING')
                       AND e.created_at > now() - make_interval(days => (public.provider_credit_policy() ->> 'contact_days')::integer)))
         THEN (SELECT a.mobile_number FROM public.accounts a WHERE a.id = p.farmer_id) END)
$function$;

/* True when the two had a job booked through the app: only then is the farmer joined to the person in the book. */
CREATE OR REPLACE FUNCTION public.provider_credit_had_job(p_account_id uuid, p_farmer_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.service_requests r
                  WHERE r.provider_account_id = p_account_id AND r.farmer_id = p_farmer_id AND r.status IN ('CONFIRMED', 'DONE'))
$function$;

/* The lines of one person, newest first. Same lines for both sides. */
CREATE OR REPLACE FUNCTION public.provider_credit_lines(p_person_id uuid, p_limit integer)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce(jsonb_agg(x.line ORDER BY x.entry_on DESC, x.created_at DESC), '[]'::jsonb)
    FROM (SELECT e.entry_on, e.created_at, jsonb_build_object(
                   'id', e.id, 'kind', e.kind, 'amount', e.amount, 'entry_on', e.entry_on, 'title', e.title,
                   'category_code', e.category_code, 'quantity', e.quantity, 'quantity_unit', e.quantity_unit,
                   'request_id', e.request_id, 'payment_method', e.payment_method, 'written_by', e.written_by,
                   'status', e.status, 'farmer_answer', e.farmer_answer, 'created_at', e.created_at) AS line
            FROM public.provider_credit_entries e WHERE e.person_id = p_person_id
           ORDER BY e.entry_on DESC, e.created_at DESC LIMIT p_limit) x
$function$;

CREATE OR REPLACE FUNCTION public.provider_credit_person_card(p_person_id uuid)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'id', p.id, 'name', p.name, 'village', p.village, 'mobile', public.provider_credit_mobile(p),
    'in_app', p.farmer_id IS NOT NULL, 'balance', public.provider_credit_balance(p.id),
    'promise_on', p.promise_on, 'reminded_at', p.reminded_at,
    'last_on', (SELECT max(e.entry_on) FROM public.provider_credit_entries e WHERE e.person_id = p.id AND e.status = 'ACTIVE'),
    'claims', (SELECT count(*) FROM public.provider_credit_entries e WHERE e.person_id = p.id AND e.status = 'WAITING'),
    'disputed', (SELECT count(*) FROM public.provider_credit_entries e WHERE e.person_id = p.id AND e.status = 'ACTIVE' AND e.farmer_answer = 'NO'))
    FROM public.provider_credit_people p WHERE p.id = p_person_id
$function$;

/* His own person, locked, so two taps at once cannot both count. */
CREATE OR REPLACE FUNCTION public.provider_credit_own_person(p_account_id uuid, p_person_id uuid)
 RETURNS public.provider_credit_people LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v public.provider_credit_people%ROWTYPE;
BEGIN
  SELECT * INTO v FROM public.provider_credit_people WHERE id = p_person_id AND account_id = p_account_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CREDIT_PERSON_NOT_FOUND'; END IF;
  RETURN v;
END
$function$;

CREATE OR REPLACE FUNCTION public.provider_credit_day_limit(p_account_id uuid)
 RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF (SELECT count(*) FROM public.provider_credit_entries e WHERE e.account_id = p_account_id AND e.created_at > now() - interval '1 day')
     >= (public.provider_credit_policy() ->> 'max_entries_per_day')::integer THEN
    RAISE EXCEPTION 'CREDIT_LIMIT_REACHED';
  END IF;
END
$function$;

-- ---------------------------------------------------------------- the provider
/* One person with his lines. */
CREATE OR REPLACE FUNCTION public.provider_credit_person(p_person_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_account uuid := public.provider_credit_account();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.provider_credit_people p WHERE p.id = p_person_id AND p.account_id = v_account) THEN
    RAISE EXCEPTION 'CREDIT_PERSON_NOT_FOUND';
  END IF;
  RETURN public.provider_credit_person_card(p_person_id)
      || jsonb_build_object('entries', public.provider_credit_lines(p_person_id, (public.provider_credit_policy() ->> 'entries_shown')::integer));
END
$function$;

/* The whole book: totals, people, and finished jobs whose money is not written down yet. */
CREATE OR REPLACE FUNCTION public.provider_credit_book()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_account uuid  := public.provider_credit_account();
  v_pol     jsonb := public.provider_credit_policy();
  v_month   date  := date_trunc('month', public.farm_services_today())::date;
  v_people  jsonb;
BEGIN
  SELECT coalesce(jsonb_agg(c.card ORDER BY (c.card ->> 'balance')::numeric DESC, c.card ->> 'name'), '[]'::jsonb) INTO v_people
    FROM (SELECT public.provider_credit_person_card(p.id) AS card
            FROM public.provider_credit_people p WHERE p.account_id = v_account AND NOT p.is_hidden) c;
  RETURN jsonb_build_object(
    'currency', v_pol ->> 'currency', 'dial_code', v_pol ->> 'dial_code',
    'due',      (SELECT coalesce(sum(greatest((x ->> 'balance')::numeric, 0)), 0) FROM jsonb_array_elements(v_people) x),
    'due_people', (SELECT count(*) FROM jsonb_array_elements(v_people) x WHERE (x ->> 'balance')::numeric > 0),
    'received_month', (SELECT coalesce(sum(e.amount), 0) FROM public.provider_credit_entries e
                        WHERE e.account_id = v_account AND e.kind = 'PAYMENT' AND e.status = 'ACTIVE' AND e.entry_on >= v_month),
    'people', v_people,
    'unwritten_jobs', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'request_id', r.id, 'kind', r.kind, 'family_code', r.family_code, 'category_code', r.category_code,
               'title', s.title, 'quantity', r.quantity, 'quantity_unit', r.quantity_unit,
               'agreed_rate', r.agreed_rate, 'agreed_unit', r.agreed_unit, 'agreed_date', r.agreed_date,
               'farmer_name', a.display_name) ORDER BY r.done_at DESC)
        FROM public.service_requests r
        JOIN public.accounts a ON a.id = r.farmer_id
        LEFT JOIN public.provider_services s ON s.id = r.provider_service_id AND s.account_id = v_account
       WHERE r.provider_account_id = v_account AND r.status = 'DONE' AND r.farmer_id <> v_account
         AND r.done_at > now() - make_interval(days => (v_pol ->> 'unwritten_job_days')::integer)
         AND NOT EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.request_id = r.id AND e.kind = 'WORK' AND e.status = 'ACTIVE')), '[]'::jsonb));
END
$function$;

/* Adds a person or changes his name, number, village or promised day. A field that is not sent stays as it is. */
CREATE OR REPLACE FUNCTION public.provider_credit_save_person(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_account uuid  := public.provider_credit_account();
  v_pol     jsonb := public.provider_credit_policy();
  v_id      uuid;
  v_new     boolean := false;
  v_mobile  text;
  v_farmer  uuid;
  v         public.provider_credit_people%ROWTYPE;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  -- one provider's people are added one after the other, so the limit and "one number once" hold
  PERFORM pg_advisory_xact_lock(hashtextextended('provider_credit:' || v_account::text, 0));
  v_mobile := nullif(right(regexp_replace(coalesce(p ->> 'mobile', ''), '\D', '', 'g'), 10), '');
  IF v_mobile IS NOT NULL AND v_mobile !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'CREDIT_MOBILE_INVALID'; END IF;
  IF p ? 'name' AND char_length(btrim(coalesce(p ->> 'name', ''))) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'CREDIT_NAME_INVALID'; END IF;
  IF char_length(coalesce(p ->> 'village', '')) > 80 THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  BEGIN
    v_id := nullif(p ->> 'id', '')::uuid;
    IF p ? 'promise_on' THEN v.promise_on := nullif(p ->> 'promise_on', '')::date; END IF;
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
    RAISE EXCEPTION 'CREDIT_INPUT_INVALID';
  END;
  IF v.promise_on IS NOT NULL AND (v.promise_on < public.farm_services_today() - 366 OR v.promise_on > public.farm_services_today() + 1096) THEN
    RAISE EXCEPTION 'CREDIT_DATE_INVALID';
  END IF;

  IF v_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.provider_credit_people x WHERE x.id = v_id) THEN
    v_new := true;
    IF NOT p ? 'name' THEN RAISE EXCEPTION 'CREDIT_NAME_INVALID'; END IF;
    IF (SELECT count(*) FROM public.provider_credit_people x WHERE x.account_id = v_account AND NOT x.is_hidden) >= (v_pol ->> 'max_people')::integer THEN
      RAISE EXCEPTION 'CREDIT_LIMIT_REACHED';
    END IF;
  ELSE
    PERFORM public.provider_credit_own_person(v_account, v_id);
  END IF;

  IF v_mobile IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.provider_credit_people x WHERE x.account_id = v_account AND x.mobile = v_mobile AND x.id IS DISTINCT FROM v_id) THEN
      RAISE EXCEPTION 'CREDIT_MOBILE_TAKEN';
    END IF;
    -- joined to the farmer's account only when the two already had a booked job
    SELECT a.id INTO v_farmer FROM public.accounts a
     WHERE a.mobile_number = v_mobile AND a.id <> v_account AND public.provider_credit_had_job(v_account, a.id) LIMIT 1;
    IF v_farmer IS NOT NULL AND EXISTS (SELECT 1 FROM public.provider_credit_people x
                                         WHERE x.account_id = v_account AND x.farmer_id = v_farmer AND x.id IS DISTINCT FROM v_id) THEN
      RAISE EXCEPTION 'CREDIT_MOBILE_TAKEN';
    END IF;
  END IF;

  IF v_new THEN
    v_id := coalesce(v_id, gen_random_uuid());
    INSERT INTO public.provider_credit_people (id, account_id, farmer_id, name, mobile, village, promise_on)
    VALUES (v_id, v_account, v_farmer, btrim(p ->> 'name'), v_mobile, nullif(btrim(p ->> 'village'), ''), v.promise_on);
  ELSE
    UPDATE public.provider_credit_people SET
      name       = CASE WHEN p ? 'name' THEN btrim(p ->> 'name') ELSE name END,
      mobile     = CASE WHEN p ? 'mobile' THEN v_mobile ELSE mobile END,
      village    = CASE WHEN p ? 'village' THEN nullif(btrim(p ->> 'village'), '') ELSE village END,
      promise_on = CASE WHEN p ? 'promise_on' THEN v.promise_on ELSE promise_on END,
      farmer_id  = coalesce(farmer_id, v_farmer),
      updated_at = now()
    WHERE id = v_id;
  END IF;
  RETURN public.provider_credit_person(v_id);
END
$function$;

/* Writes one line. The id comes from the phone, so the same tap sent twice is written once. */
CREATE OR REPLACE FUNCTION public.provider_credit_add(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_account uuid := public.provider_credit_account();
  v_today   date := public.farm_services_today();
  v_id      uuid; v_person uuid; v_on date; v_qty numeric;
  v_amount  numeric := public.provider_credit_amount(p ->> 'amount');
  v_kind    text := p ->> 'kind';
  v_unit    text := nullif(p ->> 'quantity_unit', '');
  v_cat     text := nullif(p ->> 'category_code', '');
BEGIN
  IF v_kind IS NULL OR v_kind NOT IN ('WORK', 'PAYMENT') OR char_length(coalesce(p ->> 'title', '')) > 120 THEN
    RAISE EXCEPTION 'CREDIT_INPUT_INVALID';
  END IF;
  BEGIN
    v_id := (p ->> 'id')::uuid; v_person := (p ->> 'person_id')::uuid; v_qty := nullif(p ->> 'quantity', '')::numeric;
    v_on := coalesce(nullif(p ->> 'entry_on', '')::date, v_today);
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow OR numeric_value_out_of_range THEN
    RAISE EXCEPTION 'CREDIT_INPUT_INVALID';
  END;
  IF v_id IS NULL OR v_person IS NULL THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  -- an old notebook may be copied in; a line cannot be written for a day that has not come
  IF v_on > v_today OR v_on < v_today - 1826 THEN RAISE EXCEPTION 'CREDIT_DATE_INVALID'; END IF;
  IF (v_qty IS NULL) <> (v_unit IS NULL) OR v_qty <= 0
     OR (v_unit IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.pricing_units u WHERE u.code = v_unit))
     OR (v_cat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.service_categories c WHERE c.code = v_cat)) THEN
    RAISE EXCEPTION 'CREDIT_INPUT_INVALID';
  END IF;
  PERFORM public.provider_credit_own_person(v_account, v_person);
  IF EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.id = v_id) THEN
    IF NOT EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.id = v_id AND e.person_id = v_person) THEN
      RAISE EXCEPTION 'CREDIT_INPUT_INVALID';
    END IF;
    RETURN public.provider_credit_person(v_person);
  END IF;
  PERFORM public.provider_credit_day_limit(v_account);
  INSERT INTO public.provider_credit_entries (id, person_id, account_id, kind, amount, entry_on, title, category_code, quantity, quantity_unit, payment_method)
  VALUES (v_id, v_person, v_account, v_kind, v_amount, v_on, nullif(btrim(p ->> 'title'), ''),
          CASE WHEN v_kind = 'WORK' THEN v_cat END, CASE WHEN v_kind = 'WORK' THEN v_qty END, CASE WHEN v_kind = 'WORK' THEN v_unit END,
          CASE WHEN v_kind = 'PAYMENT' THEN public.provider_credit_method(p ->> 'payment_method') END);
  -- the promised day has done its work once nothing is due
  UPDATE public.provider_credit_people SET
    is_hidden = false, updated_at = now(),
    promise_on = CASE WHEN public.provider_credit_balance(v_person) <= 0 THEN NULL ELSE promise_on END
  WHERE id = v_person;
  RETURN public.provider_credit_person(v_person);
END
$function$;

/* The money of a finished job: the full amount as work, and what was paid on the spot as a payment. */
CREATE OR REPLACE FUNCTION public.provider_credit_job(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_account uuid    := public.provider_credit_account();
  v_amount  numeric := public.provider_credit_amount(p ->> 'amount');
  v_paid    numeric := public.provider_credit_amount(coalesce(p ->> 'paid', '0'), true);
  v_method  text    := public.provider_credit_method(p ->> 'payment_method');
  r         public.service_requests%ROWTYPE;
  v_farmer  record;
  v_person  uuid; v_work uuid; v_promise date; v_written uuid;
BEGIN
  IF v_paid > v_amount OR char_length(coalesce(p ->> 'title', '')) > 120 THEN RAISE EXCEPTION 'CREDIT_AMOUNT_INVALID'; END IF;
  BEGIN
    v_work := (p ->> 'id')::uuid; v_promise := nullif(p ->> 'promise_on', '')::date;
    SELECT * INTO r FROM public.service_requests WHERE id = (p ->> 'request_id')::uuid AND provider_account_id = v_account FOR UPDATE;
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
    RAISE EXCEPTION 'CREDIT_INPUT_INVALID';
  END;
  IF v_work IS NULL THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  IF r.id IS NULL OR r.status <> 'DONE' THEN RAISE EXCEPTION 'REQUEST_NOT_AVAILABLE'; END IF;
  IF r.farmer_id = v_account THEN RAISE EXCEPTION 'CREDIT_OWN_JOB'; END IF;

  SELECT e.id, e.person_id INTO v_written, v_person FROM public.provider_credit_entries e
   WHERE e.request_id = r.id AND e.kind = 'WORK' AND e.status = 'ACTIVE';
  IF v_written IS NOT NULL THEN
    IF v_written <> v_work THEN RAISE EXCEPTION 'CREDIT_JOB_WRITTEN'; END IF;
    RETURN public.provider_credit_person(v_person);
  END IF;
  IF EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.id = v_work) THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  PERFORM public.provider_credit_day_limit(v_account);

  -- the person: joined already, or written down before with the same number, or new
  PERFORM pg_advisory_xact_lock(hashtextextended('provider_credit:' || v_account::text, 0));
  SELECT a.display_name, a.mobile_number, coalesce(v.name, l.village::text) AS village INTO v_farmer
    FROM public.accounts a LEFT JOIN public.lands l ON l.id = r.land_id LEFT JOIN public.villages v ON v.id = l.village_id
   WHERE a.id = r.farmer_id;
  SELECT x.id INTO v_person FROM public.provider_credit_people x WHERE x.account_id = v_account AND x.farmer_id = r.farmer_id;
  IF v_person IS NULL THEN
    UPDATE public.provider_credit_people SET farmer_id = r.farmer_id, updated_at = now()
     WHERE account_id = v_account AND farmer_id IS NULL AND mobile = v_farmer.mobile_number RETURNING id INTO v_person;
  END IF;
  IF v_person IS NULL THEN
    INSERT INTO public.provider_credit_people (account_id, farmer_id, name, village)
    VALUES (v_account, r.farmer_id, left(coalesce(nullif(btrim(v_farmer.display_name), ''), nullif(btrim(p ->> 'name'), ''), '—'), 80), left(v_farmer.village, 80))
    RETURNING id INTO v_person;
  END IF;
  PERFORM public.provider_credit_own_person(v_account, v_person);

  INSERT INTO public.provider_credit_entries (id, person_id, account_id, kind, amount, entry_on, title, category_code, quantity, quantity_unit, request_id)
  VALUES (v_work, v_person, v_account, 'WORK', v_amount, least(r.agreed_date, public.farm_services_today()),
          nullif(btrim(coalesce((SELECT s.title FROM public.provider_services s WHERE s.id = r.provider_service_id AND s.account_id = v_account), p ->> 'title')), ''),
          r.category_code, r.quantity, r.quantity_unit, r.id);
  IF v_paid > 0 THEN
    INSERT INTO public.provider_credit_entries (person_id, account_id, kind, amount, entry_on, request_id, payment_method, created_at)
    VALUES (v_person, v_account, 'PAYMENT', v_paid, public.farm_services_today(), r.id, v_method, now() + interval '1 millisecond');
  END IF;
  UPDATE public.provider_credit_people SET is_hidden = false, updated_at = now(),
         promise_on = CASE WHEN public.provider_credit_balance(v_person) <= 0 THEN NULL ELSE coalesce(v_promise, promise_on) END
   WHERE id = v_person;
  RETURN public.provider_credit_person(v_person);
END
$function$;

/* Strikes out a line he wrote by mistake. A payment the farmer agreed to or wrote himself stays. */
CREATE OR REPLACE FUNCTION public.provider_credit_cancel(p_entry_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_account uuid := public.provider_credit_account(); e public.provider_credit_entries%ROWTYPE;
BEGIN
  SELECT * INTO e FROM public.provider_credit_entries WHERE id = p_entry_id AND account_id = v_account FOR UPDATE;
  IF NOT FOUND OR e.status NOT IN ('ACTIVE', 'CANCELLED') THEN RAISE EXCEPTION 'CREDIT_ENTRY_NOT_FOUND'; END IF;
  IF e.kind = 'PAYMENT' AND (e.written_by = 'FARMER' OR e.farmer_answer = 'YES') THEN RAISE EXCEPTION 'CREDIT_ENTRY_LOCKED'; END IF;
  IF e.status = 'ACTIVE' THEN
    PERFORM public.provider_credit_own_person(v_account, e.person_id);
    UPDATE public.provider_credit_entries SET status = 'CANCELLED', decided_at = now() WHERE id = e.id;
  END IF;
  RETURN public.provider_credit_person(e.person_id);
END
$function$;

/* His yes or no to "I paid" written by the farmer. Only a yes counts. */
CREATE OR REPLACE FUNCTION public.provider_credit_answer(p_entry_id uuid, p_received boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_account uuid := public.provider_credit_account(); v_person uuid;
BEGIN
  IF p_received IS NULL THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  UPDATE public.provider_credit_entries SET status = CASE WHEN p_received THEN 'ACTIVE' ELSE 'REFUSED' END, decided_at = now()
   WHERE id = p_entry_id AND account_id = v_account AND status = 'WAITING' RETURNING person_id INTO v_person;
  IF v_person IS NULL THEN RAISE EXCEPTION 'CREDIT_ENTRY_NOT_FOUND'; END IF;
  UPDATE public.provider_credit_people SET updated_at = now(),
         promise_on = CASE WHEN public.provider_credit_balance(v_person) <= 0 THEN NULL ELSE promise_on END WHERE id = v_person;
  RETURN public.provider_credit_person(v_person);
END
$function$;

/* Remembers that he sent a reminder, so he sees when the last one went. */
CREATE OR REPLACE FUNCTION public.provider_credit_reminded(p_person_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_account uuid := public.provider_credit_account();
BEGIN
  PERFORM public.provider_credit_own_person(v_account, p_person_id);
  UPDATE public.provider_credit_people SET reminded_at = now(), updated_at = now() WHERE id = p_person_id;
  RETURN public.provider_credit_person(p_person_id);
END
$function$;

/* Takes a person out of the list. Only when nothing is due either way; his lines stay, and a new line brings him back. */
CREATE OR REPLACE FUNCTION public.provider_credit_hide_person(p_person_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_account uuid := public.provider_credit_account();
BEGIN
  PERFORM public.provider_credit_own_person(v_account, p_person_id);
  IF public.provider_credit_balance(p_person_id) <> 0
     OR EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.person_id = p_person_id AND e.status = 'WAITING') THEN
    RAISE EXCEPTION 'CREDIT_PERSON_HAS_BALANCE';
  END IF;
  UPDATE public.provider_credit_people SET is_hidden = true, updated_at = now() WHERE id = p_person_id;
  RETURN public.provider_credit_book();
END
$function$;

-- ---------------------------------------------------------------- the farmer
/* What is written on his account, one block per provider. */
CREATE OR REPLACE FUNCTION public.farm_credit_mine()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_farmer uuid := public.farm_services_farmer(); v_pol jsonb := public.provider_credit_policy();
BEGIN
  RETURN jsonb_build_object('currency', v_pol ->> 'currency', 'accounts', coalesce((
    SELECT jsonb_agg(x.card ORDER BY (x.card ->> 'balance')::numeric DESC, x.card ->> 'provider_name')
      FROM (SELECT jsonb_build_object(
                     'person_id', p.id, 'provider_name', sp.public_name, 'provider_type', sp.provider_type,
                     'provider_mobile', CASE WHEN public.provider_credit_balance(p.id) > 0 THEN a.mobile_number END,
                     'balance', public.provider_credit_balance(p.id), 'promise_on', p.promise_on,
                     'to_check', (SELECT count(*) FROM public.provider_credit_entries e
                                   WHERE e.person_id = p.id AND e.status = 'ACTIVE' AND e.written_by = 'PROVIDER' AND e.farmer_answer IS NULL),
                     'entries', public.provider_credit_lines(p.id, (v_pol ->> 'entries_shown')::integer)) AS card
              FROM public.provider_credit_people p
              JOIN public.service_provider_profiles sp ON sp.account_id = p.account_id
              JOIN public.accounts a ON a.id = p.account_id
             WHERE p.farmer_id = v_farmer
               AND EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.person_id = p.id)) x), '[]'::jsonb));
END
$function$;

/* "Right" or "wrong" to a line the provider wrote. He may change his mind, but not take back a yes to a payment. */
CREATE OR REPLACE FUNCTION public.farm_credit_answer(p_entry_id uuid, p_right boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_farmer uuid := public.farm_services_farmer(); v_id uuid;
BEGIN
  PERFORM public.provider_credit_policy();
  IF p_right IS NULL THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  UPDATE public.provider_credit_entries e SET farmer_answer = CASE WHEN p_right THEN 'YES' ELSE 'NO' END, farmer_answered_at = now()
    FROM public.provider_credit_people p
   WHERE e.id = p_entry_id AND p.id = e.person_id AND p.farmer_id = v_farmer AND e.status = 'ACTIVE' AND e.written_by = 'PROVIDER'
     AND (p_right OR e.kind = 'WORK' OR e.farmer_answer IS DISTINCT FROM 'YES')
  RETURNING e.id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'CREDIT_ENTRY_NOT_FOUND'; END IF;
  RETURN public.farm_credit_mine();
END
$function$;

/* "I paid": waits for the provider's yes. */
CREATE OR REPLACE FUNCTION public.farm_credit_paid(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid    := public.farm_services_farmer();
  v_pol    jsonb   := public.provider_credit_policy();
  v_today  date    := public.farm_services_today();
  v_amount numeric := public.provider_credit_amount(p ->> 'amount');
  v_method text    := public.provider_credit_method(p ->> 'payment_method');
  v_id     uuid; v_on date;
  v_person public.provider_credit_people%ROWTYPE;
BEGIN
  BEGIN
    v_id := (p ->> 'id')::uuid; v_on := coalesce(nullif(p ->> 'paid_on', '')::date, v_today);
    SELECT * INTO v_person FROM public.provider_credit_people WHERE id = (p ->> 'person_id')::uuid AND farmer_id = v_farmer FOR UPDATE;
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
    RAISE EXCEPTION 'CREDIT_INPUT_INVALID';
  END;
  IF v_id IS NULL THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  IF v_person.id IS NULL THEN RAISE EXCEPTION 'CREDIT_PERSON_NOT_FOUND'; END IF;
  IF v_on > v_today OR v_on < v_today - 366 THEN RAISE EXCEPTION 'CREDIT_DATE_INVALID'; END IF;
  IF EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.id = v_id AND e.person_id = v_person.id) THEN RETURN public.farm_credit_mine(); END IF;
  IF EXISTS (SELECT 1 FROM public.provider_credit_entries e WHERE e.id = v_id) THEN RAISE EXCEPTION 'CREDIT_INPUT_INVALID'; END IF;
  IF (SELECT count(*) FROM public.provider_credit_entries e WHERE e.person_id = v_person.id AND e.status = 'WAITING')
     >= (v_pol ->> 'max_waiting_claims')::integer
     OR (SELECT count(*) FROM public.provider_credit_entries e WHERE e.person_id = v_person.id AND e.written_by = 'FARMER' AND e.created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'CREDIT_LIMIT_REACHED';
  END IF;
  INSERT INTO public.provider_credit_entries (id, person_id, account_id, kind, amount, entry_on, payment_method, written_by, status)
  VALUES (v_id, v_person.id, v_person.account_id, 'PAYMENT', v_amount, v_on, v_method, 'FARMER', 'WAITING');
  UPDATE public.provider_credit_people SET is_hidden = false, updated_at = now() WHERE id = v_person.id;
  RETURN public.farm_credit_mine();
END
$function$;

-- ---------------------------------------------------------------- who may call what
REVOKE ALL ON FUNCTION
  public.provider_credit_policy(), public.provider_credit_account(), public.provider_credit_balance(uuid),
  public.provider_credit_amount(text, boolean), public.provider_credit_method(text), public.provider_credit_mobile(public.provider_credit_people),
  public.provider_credit_had_job(uuid, uuid), public.provider_credit_lines(uuid, integer), public.provider_credit_person_card(uuid),
  public.provider_credit_own_person(uuid, uuid), public.provider_credit_day_limit(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.provider_credit_policy(), public.provider_credit_account(), public.provider_credit_balance(uuid),
  public.provider_credit_amount(text, boolean), public.provider_credit_method(text), public.provider_credit_mobile(public.provider_credit_people),
  public.provider_credit_had_job(uuid, uuid), public.provider_credit_lines(uuid, integer), public.provider_credit_person_card(uuid),
  public.provider_credit_own_person(uuid, uuid), public.provider_credit_day_limit(uuid)
  TO service_role;
REVOKE ALL ON FUNCTION
  public.provider_credit_person(uuid), public.provider_credit_book(), public.provider_credit_save_person(jsonb), public.provider_credit_add(jsonb),
  public.provider_credit_job(jsonb), public.provider_credit_cancel(uuid), public.provider_credit_answer(uuid, boolean),
  public.provider_credit_reminded(uuid), public.provider_credit_hide_person(uuid),
  public.farm_credit_mine(), public.farm_credit_answer(uuid, boolean), public.farm_credit_paid(jsonb)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
  public.provider_credit_person(uuid), public.provider_credit_book(), public.provider_credit_save_person(jsonb), public.provider_credit_add(jsonb),
  public.provider_credit_job(jsonb), public.provider_credit_cancel(uuid), public.provider_credit_answer(uuid, boolean),
  public.provider_credit_reminded(uuid), public.provider_credit_hide_person(uuid),
  public.farm_credit_mine(), public.farm_credit_answer(uuid, boolean), public.farm_credit_paid(jsonb)
  TO anon, authenticated, service_role;

-- ---------------------------------------------------------------- check after running (all four must be true)
SELECT
  (SELECT count(*) = 2 FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relname IN ('provider_credit_people', 'provider_credit_entries') AND relrowsecurity) AS tables_ready,
  NOT EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'public'
      AND table_name IN ('provider_credit_people', 'provider_credit_entries') AND grantee IN ('anon', 'authenticated', 'PUBLIC'))                                          AS tables_closed,
  NOT has_function_privilege('anon', 'public.provider_credit_mobile(public.provider_credit_people)', 'EXECUTE')                                                            AS helpers_closed,
  (SELECT count(*) FROM public.service_categories WHERE is_other) = (SELECT count(*) FROM public.service_categories WHERE parent_code IS NULL AND is_active)               AS other_work_ready;
