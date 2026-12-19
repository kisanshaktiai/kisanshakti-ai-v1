-- Published sowing windows per crop, region, season and water regime.
-- Tells the schedule whether a sowing date is early, timely or late for that region.
-- Additive: one new empty table. Nothing reads it until verified rows are loaded.
-- Safe to run twice. Contains no DROP statement.
-- Run on the shared database through the SQL editor on 2026-12-19.
-- Rollback (table is empty and unread at this point):
--   REVOKE SELECT ON public.crop_sowing_window FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.crop_sowing_window (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_code          text NOT NULL REFERENCES public.crop_code_registry(code),
  cultivation_method text REFERENCES public.cultivation_method_master(method_code),
  region_code        text,
  season_domain      text NOT NULL DEFAULT 'season',
  season             text NOT NULL,
  window_class       text NOT NULL,
  water_regime       text NOT NULL DEFAULT 'any',
  window_event       text NOT NULL,
  start_month        smallint NOT NULL,
  start_day          smallint NOT NULL,
  end_month          smallint NOT NULL,
  end_day            smallint NOT NULL,
  source_code        text NOT NULL REFERENCES public.knowledge_sources(source_code),
  source_locator     text NOT NULL,
  source_excerpt     text NOT NULL,
  notes              text,
  review_status      text NOT NULL DEFAULT 'pending',
  is_active          boolean NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT crop_sowing_window_season_fk FOREIGN KEY (season_domain, season)
    REFERENCES public.scope_vocabulary(domain, code),
  CONSTRAINT crop_sowing_window_season_domain_chk CHECK (season_domain = 'season'),
  CONSTRAINT crop_sowing_window_region_chk CHECK (region_code IS NULL OR region_code ~ '^[A-Z]{2}-[A-Z]{2}$'),
  CONSTRAINT crop_sowing_window_class_chk CHECK (window_class IN ('early','timely','late')),
  CONSTRAINT crop_sowing_window_regime_chk CHECK (water_regime IN ('irrigated','rainfed','any')),
  CONSTRAINT crop_sowing_window_event_chk CHECK (window_event IN ('sowing','nursery_sowing','transplanting','planting','ratoon_initiation')),
  CONSTRAINT crop_sowing_window_review_chk CHECK (review_status IN ('pending','approved','rejected')),
  CONSTRAINT crop_sowing_window_dates_chk CHECK (
    start_month BETWEEN 1 AND 12 AND end_month BETWEEN 1 AND 12
    AND start_day BETWEEN 1 AND 31 AND end_day BETWEEN 1 AND 31),
  CONSTRAINT crop_sowing_window_row_key UNIQUE NULLS NOT DISTINCT
    (crop_code, cultivation_method, region_code, season, window_class, water_regime, window_event, source_code)
);

COMMENT ON TABLE public.crop_sowing_window IS
  'Published sowing windows. region_code NULL = national. A window whose end is before its start crosses the new year. Only approved, active rows are used.';

CREATE INDEX IF NOT EXISTS crop_sowing_window_lookup_idx
  ON public.crop_sowing_window (crop_code, region_code)
  WHERE is_active AND review_status = 'approved';

DO $trg$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger
                  WHERE tgrelid = 'public.crop_sowing_window'::regclass
                    AND tgname = 'trg_crop_sowing_window_updated_at') THEN
    CREATE TRIGGER trg_crop_sowing_window_updated_at
      BEFORE UPDATE ON public.crop_sowing_window
      FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
END $trg$;

ALTER TABLE public.crop_sowing_window ENABLE ROW LEVEL SECURITY;

DO $pol$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies
                  WHERE schemaname = 'public' AND tablename = 'crop_sowing_window'
                    AND policyname = 'crop_sowing_window readable to all') THEN
    CREATE POLICY "crop_sowing_window readable to all" ON public.crop_sowing_window
      FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies
                  WHERE schemaname = 'public' AND tablename = 'crop_sowing_window'
                    AND policyname = 'crop_sowing_window service write') THEN
    CREATE POLICY "crop_sowing_window service write" ON public.crop_sowing_window
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $pol$;

REVOKE ALL ON public.crop_sowing_window FROM anon, authenticated;
GRANT SELECT ON public.crop_sowing_window TO anon, authenticated;
GRANT ALL ON public.crop_sowing_window TO service_role;
