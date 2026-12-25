-- 2026-12-25 — public.land_water_verdict: the one water verdict of a field, one row per land per day.
-- Written by the proactive-evaluator edge function (service role) from the soil water account, the
-- satellite water check and the canopy reading. RECORD ONLY for now: no screen, alert or decision
-- reads this table yet.
-- Safe to run more than once. Adds one table, its index, its row-level security and one read policy.
-- Changes no existing table, function or row.

CREATE TABLE IF NOT EXISTS public.land_water_verdict (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  land_id       uuid NOT NULL REFERENCES public.lands(id) ON DELETE CASCADE,
  tenant_id     uuid,
  farmer_id     uuid,
  verdict_date  date NOT NULL,
  crop_code     text,
  level         text NOT NULL CHECK (level IN ('NOT_KNOWN','NO_STRESS','WATCH','LIKELY_STRESS','CONFIRMED_STRESS','CHECK_FIELD')),
  model_dry     boolean,
  crop_signs    smallint NOT NULL DEFAULT 0 CHECK (crop_signs BETWEEN 0 AND 2),
  high_priority boolean NOT NULL DEFAULT false,
  evidence      jsonb NOT NULL DEFAULT '[]'::jsonb,
  gaps          text[] NOT NULL DEFAULT '{}',
  quantity      jsonb,
  engine_as_of  date,
  method        text NOT NULL,
  computed_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT land_water_verdict_land_day_key UNIQUE (land_id, verdict_date)
);

COMMENT ON TABLE public.land_water_verdict IS
  'One water verdict per land per day (method WATER_VERDICT_EVIDENCE): the soil water account as cause, satellite canopy moisture and canopy position as proof on the crop. quantity = the irrigation plan from root-zone depletion when the account says dry.';

CREATE INDEX IF NOT EXISTS idx_land_water_verdict_date ON public.land_water_verdict (verdict_date DESC);

ALTER TABLE public.land_water_verdict ENABLE ROW LEVEL SECURITY;

-- Same read rule as public.land_farm_state: the service role, the land's own farmer inside his tenant, or a tenant admin.
DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'land_water_verdict' AND policyname = 'land_water_verdict_select') THEN
    CREATE POLICY land_water_verdict_select ON public.land_water_verdict FOR SELECT
      USING ((auth.role() = 'service_role'::text) OR (has_tenant_access(tenant_id) AND (farmer_id = get_current_farmer_id())) OR is_tenant_admin());
  END IF;
END
$policy$;

REVOKE ALL ON public.land_water_verdict FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.land_water_verdict FROM authenticated;
GRANT SELECT ON public.land_water_verdict TO authenticated;
GRANT ALL ON public.land_water_verdict TO service_role;

-- Check row. Expected: table_exists 1, columns 16, rls_on true, select_policies 1, write_policies 0, anon_grants 0, rows 0 on the first run.
SELECT
  (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'land_water_verdict') AS table_exists,
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'land_water_verdict') AS columns,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.land_water_verdict'::regclass) AS rls_on,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'land_water_verdict' AND cmd = 'SELECT') AS select_policies,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'land_water_verdict' AND cmd <> 'SELECT') AS write_policies,
  (SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'land_water_verdict' AND grantee = 'anon') AS anon_grants,
  (SELECT count(*) FROM public.land_water_verdict) AS rows;
