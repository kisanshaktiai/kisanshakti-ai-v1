-- Planting layout: the gap between rows and between plants that a university prints for a crop.
--
-- 1. New table crop_planting_layout. The schedule form shows its rows as choices; the schedule
--    generator reads the chosen row for the plant count. A crop is asked the question only when it
--    has rows here, so another crop is switched on by adding its rows, with no code change.
--    (cultivation_agronomy_research was checked first: it is an evidence store closed to the app,
--    has no paired-row gap, no count per acre and no sett type, so it cannot hold these choices.)
-- 2. 26 sugarcane rows for Maharashtra. 24 are the printed figures of one MPKV table, 2 are MPKV
--    recommendations that print the gaps only (count left empty, it is worked out from the gaps).
-- 3. "Rain pipe" becomes a choice in irrigation_types. It was stored but switched off. The yield
--    function read any irrigation type containing "rain" as rainfed, so it is corrected first.
--
-- Safe to run twice. No DROP, no DELETE.
-- Rollback: UPDATE public.crop_planting_layout SET is_active = false;
--           UPDATE public.irrigation_types SET is_active = false WHERE value = 'rain_pipe';

CREATE TABLE IF NOT EXISTS public.crop_planting_layout (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_code text NOT NULL REFERENCES public.crop_code_registry(code),
  cultivation_method text NOT NULL REFERENCES public.cultivation_method_master(method_code),
  region_code text,
  university_code text REFERENCES public.agri_university(university_code),
  planting_unit text NOT NULL CHECK (planting_unit IN ('seedling', 'one_eye_sett', 'two_eye_sett', 'sett', 'plant')),
  row_gap_ft numeric NOT NULL CHECK (row_gap_ft > 0),
  pair_gap_ft numeric CHECK (pair_gap_ft IS NULL OR pair_gap_ft > row_gap_ft),
  plant_pitch_ft numeric NOT NULL CHECK (plant_pitch_ft > 0),
  plant_gap_ft numeric NOT NULL CHECK (plant_gap_ft > 0),
  plants_per_acre_printed integer CHECK (plants_per_acre_printed IS NULL OR plants_per_acre_printed > 0),
  irrigation_type text,
  source_code text NOT NULL REFERENCES public.knowledge_sources(source_code),
  source_locator text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  review_status text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT crop_planting_layout_row_key UNIQUE NULLS NOT DISTINCT
    (crop_code, cultivation_method, region_code, university_code, planting_unit, row_gap_ft, pair_gap_ft, plant_pitch_ft)
);

COMMENT ON TABLE public.crop_planting_layout IS 'Row and plant gaps printed by a university for a crop and planting method; the choices of the schedule form and the basis of the plant count.';
COMMENT ON COLUMN public.crop_planting_layout.row_gap_ft IS 'Gap between two rows in feet; in a paired-row layout the gap inside the pair.';
COMMENT ON COLUMN public.crop_planting_layout.pair_gap_ft IS 'Paired rows only: the wide gap between two pairs, in feet. Empty for single rows.';
COMMENT ON COLUMN public.crop_planting_layout.plant_pitch_ft IS 'Length of row taken by one plant or sett, in feet. Used for the count.';
COMMENT ON COLUMN public.crop_planting_layout.plant_gap_ft IS 'The gap as the source prints it. Differs from the pitch only for two-eye setts: half a foot is left between setts, one sett takes one foot of row.';
COMMENT ON COLUMN public.crop_planting_layout.plants_per_acre_printed IS 'Count for one acre as printed by the source; empty when the source prints the gaps only.';
COMMENT ON COLUMN public.crop_planting_layout.irrigation_type IS 'Irrigation type (irrigation_types.value) the source recommends this layout for; empty = any.';

ALTER TABLE public.crop_planting_layout ENABLE ROW LEVEL SECURITY;

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'crop_planting_layout' AND policyname = 'crop_planting_layout_read_approved') THEN
    CREATE POLICY crop_planting_layout_read_approved ON public.crop_planting_layout
      FOR SELECT TO anon, authenticated USING (is_active AND review_status = 'approved');
  END IF;
END
$do$;

REVOKE ALL ON public.crop_planting_layout FROM anon, authenticated;
GRANT SELECT ON public.crop_planting_layout TO anon, authenticated;
GRANT ALL ON public.crop_planting_layout TO service_role;

INSERT INTO public.crop_planting_layout
  (crop_code, cultivation_method, region_code, university_code, planting_unit, row_gap_ft, pair_gap_ft,
   plant_pitch_ft, plant_gap_ft, plants_per_acre_printed, irrigation_type, source_code, source_locator, sort_order, review_status)
SELECT v.*, 'approved' FROM (VALUES
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'one_eye_sett', 4, NULL::numeric, 1, 1, 11111, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 10),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'two_eye_sett', 4, NULL::numeric, 1, 0.5, 11111, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 20),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 4, NULL::numeric, 2, 2, 5555, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 30),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 4, NULL::numeric, 1.5, 1.5, 7407, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 40),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'one_eye_sett', 4.5, NULL::numeric, 1, 1, 9876, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 50),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'two_eye_sett', 4.5, NULL::numeric, 1, 0.5, 9876, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 60),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 4.5, NULL::numeric, 2, 2, 4938, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 70),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 4.5, NULL::numeric, 1.5, 1.5, 6584, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 80),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'one_eye_sett', 5, NULL::numeric, 1, 1, 8888, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 90),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'two_eye_sett', 5, NULL::numeric, 1, 0.5, 8888, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 100),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 5, NULL::numeric, 2, 2, 4444, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 110),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 5, NULL::numeric, 1.5, 1.5, 5925, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 120),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'one_eye_sett', 6, NULL::numeric, 1, 1, 7407, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 130),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'two_eye_sett', 6, NULL::numeric, 1, 0.5, 7407, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 140),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 6, NULL::numeric, 2, 2, 3704, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 150),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 6, NULL::numeric, 1.5, 1.5, 4938, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 160),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'one_eye_sett', 2.5, 5, 1, 1, 11851, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 170),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'two_eye_sett', 2.5, 5, 1, 0.5, 11851, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 180),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 2.5, 5, 2, 2, 5926, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 190),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 2.5, 5, 1.5, 1.5, 7901, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 200),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'one_eye_sett', 3, 6, 1, 1, 9876, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 210),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'two_eye_sett', 3, 6, 1, 0.5, 9876, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 220),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 3, 6, 2, 2, 4938, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 230),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 3, 6, 1.5, 1.5, 6584, NULL::text, 'MPKV_KRISHI_DARSHANI_2026', 'Table 2, printed pages 87-88', 240),
  ('sugarcane', 'sett_planted', 'IN-MH', 'MPKV', 'one_eye_sett', 4, NULL::numeric, 1.5, 1.5, NULL::integer, NULL::text, 'MPKV_SUGARCANE_RECOMMENDATIONS_2020', 'Recommendation 46 (one-eye setts 45 cm apart in 120 cm furrow, pre-seasonal)', 250),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'MPKV', 'seedling', 3, 6, 3, 3, NULL::integer, 'drip', 'MPKV_SUGARCANE_RECOMMENDATIONS_2020', 'Recommendation 44 (90-180 x 90 cm paired rows under drip, pre-seasonal)', 260)
) AS v
ON CONFLICT ON CONSTRAINT crop_planting_layout_row_key DO NOTHING;

-- A land watered by rain pipe is irrigated, not rainfed. Only this one test changes in the function.
DO $do$
DECLARE
  d text := pg_get_functiondef('public.compute_land_yield_estimate(uuid,date)'::regprocedure);
  old_test text := $t$land.water_source, '') ILIKE '%rain%' THEN 'rainfed'$t$;
  new_test text := $t$land.water_source, '') ~* 'rain(?![ _-]*pipe)' THEN 'rainfed'$t$;
BEGIN
  IF position(new_test IN d) > 0 THEN
    RETURN;
  END IF;
  IF position(old_test IN d) = 0 THEN
    RAISE EXCEPTION 'compute_land_yield_estimate has changed since this file was written; nothing was changed';
  END IF;
  EXECUTE replace(d, old_test, new_test);
END
$do$;

UPDATE public.irrigation_types SET is_active = true WHERE value = 'rain_pipe' AND NOT is_active;

-- Check row. Expected: 26, 24, 13, 13, 0, true, true
SELECT
  (SELECT count(*) FROM public.crop_planting_layout WHERE crop_code = 'sugarcane' AND review_status = 'approved' AND is_active) AS sugarcane_layouts,
  (SELECT count(*) FROM public.crop_planting_layout WHERE crop_code = 'sugarcane' AND plants_per_acre_printed IS NOT NULL) AS with_printed_count,
  (SELECT count(*) FROM public.crop_planting_layout WHERE crop_code = 'sugarcane' AND cultivation_method = 'bud_chip_nursery') AS seedling_layouts,
  (SELECT count(*) FROM public.crop_planting_layout WHERE crop_code = 'sugarcane' AND cultivation_method = 'sett_planted') AS sett_layouts,
  (SELECT count(*) FROM public.crop_planting_layout
     WHERE plants_per_acre_printed IS NOT NULL
       AND abs(4000 / (((row_gap_ft + COALESCE(pair_gap_ft, row_gap_ft)) / 2) * 0.3 * plant_pitch_ft * 0.3) - plants_per_acre_printed) > 1.01) AS counts_not_matching_gaps,
  (SELECT is_active FROM public.irrigation_types WHERE value = 'rain_pipe') AS rain_pipe_on,
  position('(?![ _-]*pipe)' IN pg_get_functiondef('public.compute_land_yield_estimate(uuid,date)'::regprocedure)) > 0 AS yield_function_fixed;
