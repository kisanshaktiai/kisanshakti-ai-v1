-- Sugarcane: stage days, nitrogen of one variety, drip fertilizer, and the dose for a yield goal.
--
-- 1. Stage days (Maharashtra, sett planted): tillering ends on day 135 and grand growth starts on day 136, as MPKV
--    prints them. The land page already used these days; the schedule now uses the same ones.
-- 2. Pre-seasonal Co 86032: nitrogen 425 kg per hectare (170 kg per acre) in place of 400 (160).
--    MPKV prints 25 per cent more for this variety; every other total of the table follows that, 160 does not.
-- 3. Drip fertilizer: ratoon and adsali cane get a drip schedule, and the Co 86032 rows get their own (higher) figures.
--    Pre-seasonal and ratoon carry the condition the university prints with its half dose.
-- 4. New table fertilizer_yield_target_equation: the university's soil-test equations for a yield goal. The schedule
--    form offers a goal only when this table has an approved row for the crop, season, variety and water system.
-- 5. Rule SC_BP_GENERAL_001 gave a "100 tonne" dose without a published source; the text now points to the university dose.
--
-- Safe to run twice. No DROP, no DELETE.
-- Rollback of 4: UPDATE public.fertilizer_yield_target_equation SET is_active = false;

INSERT INTO public.knowledge_sources (source_code, title, publisher, authority_tier, source_type, url, publication_year, accessed_on, notes)
SELECT v.* FROM (VALUES
  ('UASD_HUKKERI_ADSALI_DRIP_2024', 'Effect of drip fertigation levels on growth, yield and quality of adsali sugarcane', 'University of Agricultural Sciences, Dharwad (International Journal of Research in Agronomy)', 4, 'peer_reviewed', 'https://doi.org/10.33545/2618060X.2024.v7.i8Sf.1292', 2024, DATE '2026-12-30', 'One site, Belagavi district, Karnataka. Used for the timing of drip doses in adsali cane.'),
  ('ICAR_IISS_STCR_EQUATIONS', 'Soil test based fertilizer recommendations for targeted yields of crops (AICRP on soil test crop response)', 'ICAR-Indian Institute of Soil Science, Bhopal', 2, 'icar_institute', NULL, NULL, DATE '2026-12-30', 'Adsali sugarcane, variety Co 7219, Rahuri centre.')
) AS v(source_code, title, publisher, authority_tier, source_type, url, publication_year, accessed_on, notes)
ON CONFLICT (source_code) DO NOTHING;

-- 1. Stage days
UPDATE public.crop_stage_regional_window w
SET das_min_override = v.a, das_max_override = v.b, source_code = 'MPKV_SUGARCANE_RECOMMENDATIONS_2020',
    source_locator = 'Year 2019-20, item 5: tillering 45 to 135, grand growth 136 to 300, maturity 301 to 360 days after planting',
    printed_from_day = v.a, printed_to_day = CASE WHEN v.a = 136 THEN w.printed_to_day ELSE v.b END,
    derivation = 'start_as_printed_in_days', notes = v.note
FROM (VALUES
  ('653f9040-86a3-4647-8efe-0780d986cdc1'::uuid, 0, 44, 'From planting to the day before tillering. MPKV prints tillering from day 45.'),
  ('49ccf635-98b4-423a-a34d-0d17a0d97e1f'::uuid, 0, 44, 'From planting to the day before tillering. MPKV prints tillering from day 45.'),
  ('4b255c59-5cc1-44ce-9075-2044386a1935'::uuid, 0, 44, 'From planting to the day before tillering. MPKV prints tillering from day 45.'),
  ('a0d497c1-1403-4d9a-a57b-c1743dea3659'::uuid, 45, 135, 'MPKV prints tillering as day 45 to 135. The water table (Krishi Darshani 2026, page 91, table 7) prints tillering 2-4 months and "early growth" 4-6 months; early growth comes after tillering, so it is no longer counted as tillering.'),
  ('d7c979aa-93e8-43cf-9a03-47cbbbc2b53c'::uuid, 45, 135, 'MPKV prints tillering as day 45 to 135. The water table (Krishi Darshani 2026, page 91, table 7) prints tillering 2-4 months and "early growth" 4-6 months; early growth comes after tillering, so it is no longer counted as tillering.'),
  ('c44efd31-a20f-4a59-861c-6b07dcff20cf'::uuid, 45, 135, 'MPKV prints tillering as day 45 to 135. The water table (Krishi Darshani 2026, page 91, table 7) prints tillering 2-4 months and "early growth" 4-6 months; early growth comes after tillering, so it is no longer counted as tillering.'),
  ('f9c35801-a348-48c8-879c-e7b5802713cb'::uuid, 136, 419, 'MPKV prints grand growth from day 136. The end is the one printed for this planting season (Krishi Darshani 2026, page 91, table 7). The "early growth" of table 7 (4-6 months) is the first part of this stage.'),
  ('0d525ad8-7f0e-4c78-b0ce-7268ebaaa003'::uuid, 136, 359, 'MPKV prints grand growth from day 136. The end is the one printed for this planting season (Krishi Darshani 2026, page 91, table 7). The "early growth" of table 7 (4-6 months) is the first part of this stage.'),
  ('ffc96bda-3008-41ab-bf93-7d5bf2f2d2fc'::uuid, 136, 299, 'MPKV prints grand growth from day 136. The end is the one printed for this planting season (Krishi Darshani 2026, page 91, table 7). The "early growth" of table 7 (4-6 months) is the first part of this stage.')
) AS v(id, a, b, note)
WHERE w.id = v.id AND w.region_code = 'IN-MH' AND w.crop_code = 'sugarcane'
  AND (w.das_min_override, w.das_max_override, w.notes) IS DISTINCT FROM (v.a, v.b, v.note);

-- 2. Nitrogen of pre-seasonal Co 86032
UPDATE public.fertilizer_recommendation_master
SET n_kg_ha = 425,
    source = 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3: pre-seasonal, variety Co 86032. The footnote gives this variety 25 per cent more chemical fertilizer than the season dose: 136:68:68 becomes 170:85:85 kg per acre. The table prints 160 for nitrogen, but its other totals all follow the 25 per cent (phosphorus and potash 68 to 85; suru 100 to 125; adsali 160 to 200), and 160 with 347 kg urea is the plain adsali figure, so 160 is read as a printing error. Split as for the season dose: nitrogen 10, 40, 10 and 40% at planting, 6-8 weeks, 12-16 weeks and big earthing-up; phosphorus and potash half at planting and half at big earthing-up'
WHERE id = '5c1f0a52-6d0e-4d1b-9b7e-86032c0a0b01' AND n_kg_ha IS DISTINCT FROM 425;

-- 3. Drip schedules (kg per acre for each period)
UPDATE public.fertilizer_recommendation_master f SET fertigation_schedule = v.s
FROM (VALUES
  ('81a9e133-43d0-4de2-a7d2-111f1ecf466b'::uuid, '{"source": "MPKV Krishi Darshani 2026, printed page 90, table 4 (suru cane, water-soluble fertilizer through drip, kg per acre). The general figures are raised by 25 per cent, the increase the same book prints for the chemical fertilizer of Co 86032 (footnote of table 3, printed page 89).", "periods": [{"week_from": 1, "week_to": 4, "doses": 4, "N": 15.0, "P2O5": 4.5, "K2O": 4.5}, {"week_from": 5, "week_to": 9, "doses": 5, "N": 35.0, "P2O5": 16.0, "K2O": 7.0}, {"week_from": 10, "week_to": 20, "doses": 11, "N": 50.0, "P2O5": 25.5, "K2O": 16.0}, {"week_from": 21, "week_to": 26, "doses": 6, "N": 0.0, "P2O5": 0.0, "K2O": 18.5}]}'::jsonb),
  ('a3c00ba7-930f-4a2c-8c3a-beb700ce97af'::uuid, '{"source": "MPKV Krishi Darshani 2026, printed page 90, table 5 (pre-seasonal plant cane, water-soluble fertilizer through drip, kg per acre); conditions on printed page 102 (2017)", "note": "This is half of the usual dose. The university gives it together with farmyard manure, sett treatment with Acetobacter and phosphorus bacteria, and biofertilizers. If you do not use them, give the full dose: 136 kg nitrogen, 68 kg phosphorus and 68 kg potash per acre.", "periods": [{"week_from": 2, "week_to": 5, "doses": 4, "N": 2.8, "P2O5": 1.2, "K2O": 0.8}, {"week_from": 6, "week_to": 11, "doses": 6, "N": 12.4, "P2O5": 6.0, "K2O": 2.0}, {"week_from": 12, "week_to": 15, "doses": 4, "N": 13.6, "P2O5": 6.8, "K2O": 1.2}, {"week_from": 16, "week_to": 21, "doses": 6, "N": 16.4, "P2O5": 8.0, "K2O": 4.0}, {"week_from": 22, "week_to": 27, "doses": 6, "N": 12.4, "P2O5": 6.0, "K2O": 4.0}, {"week_from": 28, "week_to": 31, "doses": 4, "N": 5.6, "P2O5": 2.8, "K2O": 4.0}, {"week_from": 32, "week_to": 37, "doses": 6, "N": 5.6, "P2O5": 2.8, "K2O": 8.0}, {"week_from": 38, "week_to": 41, "doses": 4, "N": 0.0, "P2O5": 0.0, "K2O": 5.6}, {"week_from": 42, "week_to": 45, "doses": 4, "N": 0.0, "P2O5": 0.0, "K2O": 4.0}]}'::jsonb),
  ('5c1f0a52-6d0e-4d1b-9b7e-86032c0a0b01'::uuid, '{"source": "MPKV Krishi Darshani 2026, printed page 90, table 5 (pre-seasonal plant cane, water-soluble fertilizer through drip, kg per acre); conditions on printed page 102 (2017). The general figures are raised by 25 per cent, the increase the same book prints for the chemical fertilizer of Co 86032 (footnote of table 3, printed page 89).", "note": "This is half of the usual dose. The university gives it together with farmyard manure, sett treatment with Acetobacter and phosphorus bacteria, and biofertilizers. If you do not use them, give the full dose: 170 kg nitrogen, 85 kg phosphorus and 85 kg potash per acre.", "periods": [{"week_from": 2, "week_to": 5, "doses": 4, "N": 3.5, "P2O5": 1.5, "K2O": 1.0}, {"week_from": 6, "week_to": 11, "doses": 6, "N": 15.5, "P2O5": 7.5, "K2O": 2.5}, {"week_from": 12, "week_to": 15, "doses": 4, "N": 17.0, "P2O5": 8.5, "K2O": 1.5}, {"week_from": 16, "week_to": 21, "doses": 6, "N": 20.5, "P2O5": 10.0, "K2O": 5.0}, {"week_from": 22, "week_to": 27, "doses": 6, "N": 15.5, "P2O5": 7.5, "K2O": 5.0}, {"week_from": 28, "week_to": 31, "doses": 4, "N": 7.0, "P2O5": 3.5, "K2O": 5.0}, {"week_from": 32, "week_to": 37, "doses": 6, "N": 7.0, "P2O5": 3.5, "K2O": 10.0}, {"week_from": 38, "week_to": 41, "doses": 4, "N": 0.0, "P2O5": 0.0, "K2O": 7.0}, {"week_from": 42, "week_to": 45, "doses": 4, "N": 0.0, "P2O5": 0.0, "K2O": 5.0}]}'::jsonb),
  ('9cde57af-073d-4891-a632-c96cea23d45e'::uuid, '{"source": "MPKV Krishi Darshani 2026, printed page 90, table 5 (ratoon, water-soluble fertilizer through drip, kg per acre); conditions on printed page 102 (2017)", "note": "This is half of the usual dose. The university gives it together with the trash kept in the field and biofertilizers. If you do not use them, give the full dose: 100 kg nitrogen, 46 kg phosphorus and 46 kg potash per acre.", "periods": [{"week_from": 2, "week_to": 5, "doses": 4, "N": 2.0, "P2O5": 0.8, "K2O": 0.8}, {"week_from": 6, "week_to": 11, "doses": 6, "N": 9.2, "P2O5": 4.4, "K2O": 1.2}, {"week_from": 12, "week_to": 15, "doses": 4, "N": 10.0, "P2O5": 4.8, "K2O": 0.8}, {"week_from": 16, "week_to": 21, "doses": 6, "N": 12.0, "P2O5": 5.6, "K2O": 2.8}, {"week_from": 22, "week_to": 27, "doses": 6, "N": 8.8, "P2O5": 4.0, "K2O": 2.8}, {"week_from": 28, "week_to": 31, "doses": 4, "N": 4.0, "P2O5": 2.0, "K2O": 2.8}, {"week_from": 32, "week_to": 37, "doses": 6, "N": 4.0, "P2O5": 1.6, "K2O": 5.6}, {"week_from": 38, "week_to": 41, "doses": 4, "N": 0.0, "P2O5": 0.0, "K2O": 3.6}, {"week_from": 42, "week_to": 45, "doses": 4, "N": 0.0, "P2O5": 0.0, "K2O": 2.8}]}'::jsonb),
  ('15149361-cd20-4f95-b70b-13fe5350f961'::uuid, '{"source": "MPKV Krishi Darshani 2026, printed page 90, table 5 (ratoon, water-soluble fertilizer through drip, kg per acre); conditions on printed page 102 (2017). The general figures are raised by 25 per cent, the increase the same book prints for the chemical fertilizer of Co 86032 (footnote of table 3, printed page 89).", "note": "This is half of the usual dose. The university gives it together with the trash kept in the field and biofertilizers. If you do not use them, give the full dose: 126 kg nitrogen, 58 kg phosphorus and 58 kg potash per acre.", "periods": [{"week_from": 2, "week_to": 5, "doses": 4, "N": 2.5, "P2O5": 1.0, "K2O": 1.0}, {"week_from": 6, "week_to": 11, "doses": 6, "N": 11.5, "P2O5": 5.5, "K2O": 1.5}, {"week_from": 12, "week_to": 15, "doses": 4, "N": 12.5, "P2O5": 6.0, "K2O": 1.0}, {"week_from": 16, "week_to": 21, "doses": 6, "N": 15.0, "P2O5": 7.0, "K2O": 3.5}, {"week_from": 22, "week_to": 27, "doses": 6, "N": 11.0, "P2O5": 5.0, "K2O": 3.5}, {"week_from": 28, "week_to": 31, "doses": 4, "N": 5.0, "P2O5": 2.5, "K2O": 3.5}, {"week_from": 32, "week_to": 37, "doses": 6, "N": 5.0, "P2O5": 2.0, "K2O": 7.0}, {"week_from": 38, "week_to": 41, "doses": 4, "N": 0.0, "P2O5": 0.0, "K2O": 4.5}, {"week_from": 42, "week_to": 45, "doses": 4, "N": 0.0, "P2O5": 0.0, "K2O": 3.5}]}'::jsonb),
  ('68964496-0e53-41e8-9d73-579353b9f399'::uuid, '{"source": "Season dose: MPKV (this row). Timing: adsali drip trial, Hukkeri, Belagavi district (UAS Dharwad), doi 10.33545/2618060X.2024.v7.i8Sf.1292: 10:10:10 per cent of N:P2O5:K2O in the soil at planting, 5:0:0 up to day 45, 35:35:15 from day 46 to 135, 50:55:35 from day 136 to 225, 0:0:40 from day 226 to 380, every 15 days. MPKV prints no drip table for adsali cane.", "periods": [{"week_from": 1, "week_to": 1, "doses": 1, "N": 17.81, "P2O5": 7.69, "K2O": 7.69, "in_soil": true}, {"week_from": 3, "week_to": 7, "doses": 3, "N": 8.9, "P2O5": 0.0, "K2O": 0.0, "interval_days": 15}, {"week_from": 9, "week_to": 19, "doses": 6, "N": 62.32, "P2O5": 26.91, "K2O": 11.53, "interval_days": 15}, {"week_from": 21, "week_to": 31, "doses": 6, "N": 89.03, "P2O5": 42.29, "K2O": 26.91, "interval_days": 15}, {"week_from": 34, "week_to": 53, "doses": 10, "N": 0.0, "P2O5": 0.0, "K2O": 30.76, "interval_days": 15}]}'::jsonb),
  ('8b05e013-f1ef-4b5f-824b-e5dc40d88e16'::uuid, '{"source": "Season dose: MPKV (this row). Timing: adsali drip trial, Hukkeri, Belagavi district (UAS Dharwad), doi 10.33545/2618060X.2024.v7.i8Sf.1292: 10:10:10 per cent of N:P2O5:K2O in the soil at planting, 5:0:0 up to day 45, 35:35:15 from day 46 to 135, 50:55:35 from day 136 to 225, 0:0:40 from day 226 to 380, every 15 days. MPKV prints no drip table for adsali cane.", "periods": [{"week_from": 1, "week_to": 1, "doses": 1, "N": 20.23, "P2O5": 8.6, "K2O": 8.6, "in_soil": true}, {"week_from": 3, "week_to": 7, "doses": 3, "N": 10.12, "P2O5": 0.0, "K2O": 0.0, "interval_days": 15}, {"week_from": 9, "week_to": 19, "doses": 6, "N": 70.82, "P2O5": 30.1, "K2O": 12.9, "interval_days": 15}, {"week_from": 21, "week_to": 31, "doses": 6, "N": 101.17, "P2O5": 47.3, "K2O": 30.1, "interval_days": 15}, {"week_from": 34, "week_to": 53, "doses": 10, "N": 0.0, "P2O5": 0.0, "K2O": 34.4, "interval_days": 15}]}'::jsonb)
) AS v(id, s)
WHERE f.id = v.id AND f.crop_code = 'sugarcane' AND f.fertigation_schedule IS DISTINCT FROM v.s;

-- 4. Yield goal equations
CREATE TABLE IF NOT EXISTS public.fertilizer_yield_target_equation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_code text NOT NULL REFERENCES public.crop_code_registry(code),
  region_code text,
  university_code text REFERENCES public.agri_university(university_code),
  season text,
  crop_cycle text,
  irrigation_type text,
  variety_id uuid REFERENCES public.master_products(id),
  targets_t_ha numeric[] NOT NULL CHECK (cardinality(targets_t_ha) > 0),
  n_target numeric NOT NULL CHECK (n_target > 0), n_soil numeric NOT NULL CHECK (n_soil >= 0), n_manure numeric NOT NULL DEFAULT 0 CHECK (n_manure >= 0),
  p_target numeric NOT NULL CHECK (p_target > 0), p_soil numeric NOT NULL CHECK (p_soil >= 0), p_manure numeric NOT NULL DEFAULT 0 CHECK (p_manure >= 0),
  k_target numeric NOT NULL CHECK (k_target > 0), k_soil numeric NOT NULL CHECK (k_soil >= 0), k_manure numeric NOT NULL DEFAULT 0 CHECK (k_manure >= 0),
  soil_n_min numeric, soil_p_min numeric, soil_k_min numeric,
  dose_fraction numeric NOT NULL DEFAULT 1 CHECK (dose_fraction > 0 AND dose_fraction <= 1),
  source text NOT NULL,
  source_code text NOT NULL REFERENCES public.knowledge_sources(source_code),
  authority text,
  notes text,
  review_status text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fertilizer_yield_target_equation_row_key UNIQUE NULLS NOT DISTINCT (crop_code, region_code, season, crop_cycle, irrigation_type, variety_id, source_code)
);
COMMENT ON TABLE public.fertilizer_yield_target_equation IS 'Printed soil-test equations for a yield goal: kg per hectare = target x goal (t/ha) - soil x soil test (kg/ha) - manure x farmyard manure (t/ha), then x dose_fraction.';
COMMENT ON COLUMN public.fertilizer_yield_target_equation.targets_t_ha IS 'Yield goals (tonnes per hectare) the source printed or tested with this equation. No other goal is offered.';
COMMENT ON COLUMN public.fertilizer_yield_target_equation.soil_n_min IS 'Poorest soil the dose is worked out for (kg per hectare); a poorer soil is read as this one, so the dose does not grow without limit.';
COMMENT ON COLUMN public.fertilizer_yield_target_equation.dose_fraction IS 'Part of the worked-out dose the source gives (0.8 when it is given through the drip at 80 per cent).';
ALTER TABLE public.fertilizer_yield_target_equation ENABLE ROW LEVEL SECURITY;
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fertilizer_yield_target_equation' AND policyname = 'fertilizer_yield_target_equation_read_approved') THEN
    CREATE POLICY fertilizer_yield_target_equation_read_approved ON public.fertilizer_yield_target_equation
      FOR SELECT TO anon, authenticated USING (is_active AND review_status = 'approved');
  END IF;
END
$do$;
REVOKE ALL ON public.fertilizer_yield_target_equation FROM anon, authenticated;
GRANT SELECT ON public.fertilizer_yield_target_equation TO anon, authenticated;
GRANT ALL ON public.fertilizer_yield_target_equation TO service_role;

INSERT INTO public.fertilizer_yield_target_equation
  (crop_code, region_code, university_code, season, crop_cycle, irrigation_type, variety_id, targets_t_ha,
   n_target, n_soil, n_manure, p_target, p_soil, p_manure, k_target, k_soil, k_manure,
   soil_n_min, soil_p_min, soil_k_min, dose_fraction, source, source_code, authority, notes, review_status, is_active)
VALUES
  ('sugarcane', 'IN-MH', 'MPKV', 'pre_seasonal', 'plant', NULL, '4e91b7a8-cbab-49da-8f14-af8d793b1c99', ARRAY[175, 200],
   4.03, 1.43, 3.81, 1.23, 2.44, 1.83, 2.26, 0.55, 1.40, 160, 10, 250, 1,
   'MPKV Krishi Darshani 2026, printed page 101 (2014): yield target equation for pre-seasonal sugarcane, variety Phule 265, goal 200 tonnes per hectare, with farmyard manure', 'MPKV_KRISHI_DARSHANI_2026', 'MPKV Rahuri',
   'Medium-deep black soils of western Maharashtra. In the check trial at Padegaon the goals 175 and 200 t/ha gave 177.94 and 201.21 t/ha with farmyard manure. Soil limits: lowest rows of the printed dose table of the same work.', 'approved', true),
  ('sugarcane', 'IN-MH', 'MPKV', 'suru', 'plant', 'drip', NULL, ARRAY[150],
   6.60, 2.30, 1.69, 2.10, 8.00, 0.75, 2.60, 0.38, 1.26, 160, 10, 250, 0.8,
   'MPKV Research Recommendations 2024, item 17: suru sugarcane, goal 150 tonnes per hectare, 80 per cent of the worked-out dose through the drip, with farmyard manure', 'MPKV_RESEARCH_RECOMMENDATIONS_2024_EN', 'MPKV Rahuri',
   'The item prints no soil limits; those of the pre-seasonal dose table of the same university are used as the lowest values.', 'approved', true),
  ('sugarcane', 'IN-MH', NULL, 'adsali', 'plant', NULL, NULL, ARRAY[175, 200],
   4.39, 1.56, 0, 1.62, 4.56, 0, 1.86, 0.37, 0, 100, 6, 200, 1,
   'ICAR-IISS, soil test based equations: adsali sugarcane, variety Co 7219, Rahuri centre', 'ICAR_IISS_STCR_EQUATIONS', 'ICAR-IISS Bhopal',
   'Kept for the record, NOT offered to farmers: old variety, worked out without manure, and it asks up to 722 kg nitrogen per hectare against the 440 kg MPKV recommends for adsali cane in 2026.', 'pending', false)
ON CONFLICT ON CONSTRAINT fertilizer_yield_target_equation_row_key DO NOTHING;

-- 5. The rule without a published source
UPDATE public.decision_rules
SET action_text = 'Get the soil tested before planting. Give the nitrogen, phosphorus and potash dose that your state agricultural university recommends for your planting season and variety, and give the nitrogen in parts, the last part at the big earthing-up.',
    scientific_source = 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3 (season-wise dose and splits); the earlier 100 tonne dose had no published source'
WHERE rule_id = 'SC_BP_GENERAL_001' AND action_text LIKE '%100 tonne target%';

SELECT
  (SELECT count(*) FROM public.crop_stage_regional_window WHERE crop_code = 'sugarcane' AND region_code = 'IN-MH' AND cultivation_method = 'sett_planted' AND (das_min_override, das_max_override) IN ((0,44),(45,135),(136,299),(136,359),(136,419))) AS stage_rows_9,
  (SELECT n_kg_ha FROM public.fertilizer_recommendation_master WHERE id = '5c1f0a52-6d0e-4d1b-9b7e-86032c0a0b01') AS nitrogen_425,
  (SELECT count(*) FROM public.fertilizer_recommendation_master WHERE crop_code = 'sugarcane' AND fertigation_schedule IS NOT NULL) AS drip_schedules_8,
  (SELECT count(*) FROM public.fertilizer_yield_target_equation WHERE is_active AND review_status = 'approved') AS yield_goal_equations_2,
  (SELECT count(*) FROM public.decision_rules WHERE is_active AND action_text LIKE '%100 tonne target%') AS unsupported_rule_0;
