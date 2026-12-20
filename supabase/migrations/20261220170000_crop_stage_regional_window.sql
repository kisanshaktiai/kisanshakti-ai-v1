-- Regional stage calendar: the stage windows a state's own source prints for a crop.
--
-- WHY: crop_stage_master holds ONE calendar per crop, with no region. Wheat is stored with the
-- north-India calendar (flowering day 95, harvest day 145) and that calendar was served in
-- Maharashtra, where the state university prints flowering at 60-65 days.
--
-- DESIGN: mirrors variety_phenology_profile (a window override keyed by the SAME crop_stage_master
-- row), with the scope columns of crop_sowing_window (region, season, sowing class, water regime).
--   * A row replaces das_min/das_max of its stage for lands in that region and context.
--   * stage_present = false takes a stage the region's source does not print OUT of that region's
--     calendar, instead of leaving it at another region's day. Nothing is interpolated.
--   * printed_from_day / printed_to_day keep the days exactly as the source prints them.
--   * No stage row is created, changed or deleted. crop_stage_master is not touched.
--
-- LIVE EFFECT of this file: none. The table is empty; the reader ignores an empty table.
-- Safe to run twice. No DROP, no session state.

CREATE TABLE IF NOT EXISTS public.crop_stage_regional_window (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_code          text NOT NULL REFERENCES public.crop_code_registry(code),
  stage_uuid         uuid NOT NULL REFERENCES public.crop_stage_master(id),
  region_code        text NOT NULL CHECK (region_code ~ '^[A-Z]{2}-[A-Z]{2}$'),
  cultivation_method text REFERENCES public.cultivation_method_master(method_code),
  season_domain      text NOT NULL DEFAULT 'season' CHECK (season_domain = 'season'),
  season             text,
  window_class       text CHECK (window_class IS NULL OR window_class IN ('early','timely','late')),
  water_regime       text NOT NULL DEFAULT 'any' CHECK (water_regime IN ('irrigated','rainfed','any')),
  stage_present      boolean NOT NULL DEFAULT true,
  das_min_override   integer,
  das_max_override   integer,
  das_reference      text,
  printed_from_day   integer,
  printed_to_day     integer,
  derivation         text NOT NULL,
  source_code        text NOT NULL REFERENCES public.knowledge_sources(source_code),
  source_locator     text NOT NULL,
  source_excerpt     text,
  notes              text,
  review_status      text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected')),
  is_active          boolean NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT crop_stage_regional_window_season_fk FOREIGN KEY (season_domain, season) REFERENCES public.scope_vocabulary(domain, code),
  CONSTRAINT crop_stage_regional_window_days_chk CHECK (
    (stage_present = false AND das_min_override IS NULL AND das_max_override IS NULL)
    OR (stage_present = true AND das_min_override IS NOT NULL AND das_max_override IS NOT NULL AND das_min_override <= das_max_override)),
  CONSTRAINT crop_stage_regional_window_printed_chk CHECK (printed_from_day IS NULL OR printed_to_day IS NULL OR printed_from_day <= printed_to_day),
  CONSTRAINT crop_stage_regional_window_row_key UNIQUE NULLS NOT DISTINCT (stage_uuid, region_code, cultivation_method, season, window_class, water_regime)
);

COMMENT ON TABLE public.crop_stage_regional_window IS
  'Stage windows a region''s own published source prints for a crop. Overrides crop_stage_master das_min/das_max for lands of that region and context; stage_present=false leaves a stage out of that region''s calendar. Read by ai-smart-schedule (getStages).';

CREATE INDEX IF NOT EXISTS crop_stage_regional_window_lookup_idx
  ON public.crop_stage_regional_window (crop_code, region_code) WHERE is_active AND review_status = 'approved';

DO $guard$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'crop_stage_regional_window_set_updated_at' AND tgrelid = 'public.crop_stage_regional_window'::regclass) THEN
    CREATE TRIGGER crop_stage_regional_window_set_updated_at BEFORE UPDATE ON public.crop_stage_regional_window
      FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
END $guard$;

ALTER TABLE public.crop_stage_regional_window ENABLE ROW LEVEL SECURITY;

DO $guard$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'crop_stage_regional_window' AND policyname = 'crop_stage_regional_window_read') THEN
    CREATE POLICY crop_stage_regional_window_read ON public.crop_stage_regional_window FOR SELECT TO anon, authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'crop_stage_regional_window' AND policyname = 'crop_stage_regional_window_service_write') THEN
    CREATE POLICY crop_stage_regional_window_service_write ON public.crop_stage_regional_window FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $guard$;

REVOKE ALL ON public.crop_stage_regional_window FROM anon, authenticated;
GRANT SELECT ON public.crop_stage_regional_window TO anon, authenticated;
GRANT ALL ON public.crop_stage_regional_window TO service_role;
