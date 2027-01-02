-- 2027-01-02 — public.land_field_outlook: the daily field outlook, one row per land per IST day.
-- Written by the proactive-evaluator edge function (service role) from the soil water account carried
-- forward with the forecast, the coming days' weather, the optical passes and the planting date.
-- RECORD ONLY for now: no screen, alert or decision reads this table yet.
-- Safe to run more than once. Adds one table, its index, its row-level security and one read policy.
-- Changes no existing table, function or row. Same shape and same rules as public.land_water_verdict.

CREATE TABLE IF NOT EXISTS public.land_field_outlook (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  land_id              uuid NOT NULL REFERENCES public.lands(id) ON DELETE CASCADE,
  tenant_id            uuid,
  farmer_id            uuid,
  outlook_date         date NOT NULL,
  crop_code            text,
  horizon_days         smallint NOT NULL,
  weather_cell         text,
  water_state          text NOT NULL CHECK (water_state IN ('not_known','due_now','due_in_forecast','due_later','not_due_in_range')),
  water_days_no_rain   smallint,
  water_days_with_rain smallint,
  canopy_trend         text NOT NULL CHECK (canopy_trend IN ('rising','steady','falling','no_basis')),
  since_planting       text NOT NULL CHECK (since_planting IN ('risen','not_risen','no_basis')),
  outlook              jsonb NOT NULL DEFAULT '{}'::jsonb,
  forecast_days        jsonb NOT NULL DEFAULT '[]'::jsonb,
  gaps                 text[] NOT NULL DEFAULT '{}',
  engine_as_of         date,
  method               text NOT NULL,
  computed_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT land_field_outlook_land_day_key UNIQUE (land_id, outlook_date)
);

COMMENT ON TABLE public.land_field_outlook IS
  'One field outlook per land per IST day (method FIELD_OUTLOOK): the day the readily available soil water runs out (FAO-56 account carried forward with forecast crop use and rain), the coming days'' weather, the canopy against its own passes (same-date scene drops left out) and whether greenness rose since planting (a fact about the field, not a verdict about the crop). Record only.';

CREATE INDEX IF NOT EXISTS idx_land_field_outlook_date ON public.land_field_outlook (outlook_date DESC);

ALTER TABLE public.land_field_outlook ENABLE ROW LEVEL SECURITY;

-- Same read rule as public.land_water_verdict: the service role, the land's own farmer inside his tenant, or a tenant admin.
DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'land_field_outlook' AND policyname = 'land_field_outlook_select') THEN
    CREATE POLICY land_field_outlook_select ON public.land_field_outlook FOR SELECT
      USING ((auth.role() = 'service_role'::text) OR (has_tenant_access(tenant_id) AND (farmer_id = get_current_farmer_id())) OR is_tenant_admin());
  END IF;
END
$policy$;

REVOKE ALL ON public.land_field_outlook FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.land_field_outlook FROM authenticated;
GRANT SELECT ON public.land_field_outlook TO authenticated;
GRANT ALL ON public.land_field_outlook TO service_role;

-- Check row. Expected: table_exists 1, columns 19, rls_on true, select_policies 1, write_policies 0, anon_grants 0, rows 0 on the first run.
SELECT
  (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'land_field_outlook') AS table_exists,
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'land_field_outlook') AS columns,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.land_field_outlook'::regclass) AS rls_on,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'land_field_outlook' AND cmd = 'SELECT') AS select_policies,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'land_field_outlook' AND cmd <> 'SELECT') AS write_policies,
  (SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'land_field_outlook' AND grantee = 'anon') AS anon_grants,
  (SELECT count(*) FROM public.land_field_outlook) AS rows;
