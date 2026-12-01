-- 2026-12-01 — Sugarcane plant-cane (sett_planted) stage windows aligned to the published
-- Maharashtra calendar already held in crop_stage_research:
--   MPKV_SUGARCANE_RECOMMENDATIONS_2020, Recommendation 5 (2019-20), suru cane:
--     tillering 45-135, grand growth 136-300, maturity 301-360 days after planting.
--   (ICAR-AICRP 2017 / TNAU CPG give 1-35 / 36-100 / 101-270 / 271-harvest for the tropical
--    zone; those rows stay in crop_stage_research as the peninsular reference.)
-- Live crop_stage_master before this migration (verified 2026-12-01):
--   GERMINATION 15-30, TILLERING 60-119, GRAND_GROWTH 120-240, MATURATION 270-360 (biological),
--   MATURITY 240-365 (alias), RIPENING 240-330 (alias), VEGETATIVE 60-120 and CANE_FORMATION
--   120-240 (aliases). No source uses "maturation" as the stage name; every source says
--   "maturity", and the 16 active sugarcane rules tagged stage_applicable={maturity} anchored to
--   nothing because the only "maturity" row was an alias (the generator ignores alias rows).
-- Changes (plant cycle, sett_planted only; every UPDATE is guarded on the live value, so a re-run
-- changes nothing):
--   1. GERMINATION 0-44. MPKV gives no germination window; 0 is planting day and 44 is the day
--      before MPKV tillering starts. ICAR-SBI/TNAU give 0-35 for the tropical zone. The upper
--      bound is therefore inferred from MPKV and is recorded as such in stage_description.
--   2. TILLERING 45-135 (MPKV). Alias VEGETATIVE follows its canonical window.
--   3. GRAND_GROWTH 136-300 (MPKV). Alias CANE_FORMATION follows its canonical window.
--   4. MATURITY becomes the biological stage, 301-360 (MPKV); MATURATION and RIPENING become its
--      aliases. prev/next pointers and crop_stage_graph edges that pointed at MATURATION now point
--      at MATURITY. MATURATION's NDVI band moves to MATURITY (it was the only row carrying one).
-- Not changed here (open for the agronomist): SEEDLING 30-60 and EARLY_GROWTH 15-60
-- (lifecycle_variant rows still counted as stages; 20 active rules are tagged only {seedling}),
-- HARVEST 300-390, PRE_HARVEST 300-365, the ratoon cycle, and the bud_chip_nursery graph.
-- No session state; no deletes.

-- Order of the window updates matters: the exclusion constraint stage_no_overlap_excl forbids
-- overlapping biological windows and is checked per statement, so MATURATION is demoted to an
-- alias first, then MATURITY, GRAND_GROWTH, TILLERING and GERMINATION are widened from the end of
-- the season backwards (each new window only touches windows already moved).

-- 4b. MATURATION and RIPENING become aliases of MATURITY
UPDATE public.crop_stage_master
   SET stage_node_type = 'alias',
       canonical_stage_id = 'fe87b3bb-d29a-49a3-aaff-170f5b748256',
       das_min = 301, das_max = 360,
       prev_stage_id = NULL, next_stage_id = NULL,
       stage_description = 'Alias of SUGARCANE_MATURITY (no source names this stage "maturation").',
       updated_at = now()
 WHERE id = 'af6e3c43-73a5-4bc4-a682-8b533a0d2295'
   AND crop_code = 'sugarcane' AND stage_code = 'SUGARCANE_MATURATION'
   AND stage_node_type = 'biological';

UPDATE public.crop_stage_master
   SET canonical_stage_id = 'fe87b3bb-d29a-49a3-aaff-170f5b748256',
       das_min = 301, das_max = 360, updated_at = now()
 WHERE id = 'd1d6dc55-d368-4aee-bc85-71dcaf8c6f21'
   AND crop_code = 'sugarcane' AND stage_code = 'SUGARCANE_RIPENING' AND stage_node_type = 'alias'
   AND das_min = 240 AND das_max = 330;

-- 4a. MATURITY becomes the biological stage 301-360 (MPKV Rec. 5, 2019-20)
UPDATE public.crop_stage_master
   SET das_min = 301, das_max = 360,
       stage_node_type = 'biological',
       canonical_stage_id = NULL,
       expected_ndvi_min = COALESCE(expected_ndvi_min, 0.50),
       expected_ndvi_max = COALESCE(expected_ndvi_max, 0.78),
       prev_stage_id = 'cdf57c19-a2f3-4c4f-a865-4bae435e7ea3',
       next_stage_id = 'cc1e848b-1ced-48ac-b8c6-fe1e07880f16',
       stage_description = 'Sugar accumulation. 301-360 days after planting (MPKV Rec. 5, 2019-20, suru cane, Maharashtra).',
       updated_at = now()
 WHERE id = 'fe87b3bb-d29a-49a3-aaff-170f5b748256'
   AND crop_code = 'sugarcane' AND stage_code = 'SUGARCANE_MATURITY'
   AND stage_node_type = 'alias';

-- 3. GRAND_GROWTH 136-300 (MPKV Rec. 5, 2019-20)
UPDATE public.crop_stage_master
   SET das_min = 136, das_max = 300,
       stage_description = 'Rapid cane elongation. 136-300 days after planting (MPKV Rec. 5, 2019-20, suru cane, Maharashtra).',
       updated_at = now()
 WHERE id = 'cdf57c19-a2f3-4c4f-a865-4bae435e7ea3'
   AND crop_code = 'sugarcane' AND stage_code = 'SUGARCANE_GRAND_GROWTH'
   AND das_min = 120 AND das_max = 240;

UPDATE public.crop_stage_master
   SET das_min = 136, das_max = 300, updated_at = now()
 WHERE id = '6da934b1-e722-467f-a4ad-a50803d6684a'
   AND crop_code = 'sugarcane' AND stage_code = 'SUGARCANE_CANE_FORMATION' AND stage_node_type = 'alias'
   AND das_min = 120 AND das_max = 240;

-- 2. TILLERING 45-135 (MPKV Rec. 5, 2019-20)
UPDATE public.crop_stage_master
   SET das_min = 45, das_max = 135,
       stage_description = 'Multiple shoots forming. 45-135 days after planting (MPKV Rec. 5, 2019-20, suru cane, Maharashtra).',
       updated_at = now()
 WHERE id = '5f1b6115-bb90-4053-9e2d-91b0ede9065b'
   AND crop_code = 'sugarcane' AND stage_code = 'SUGARCANE_TILLERING'
   AND das_min = 60 AND das_max = 119;

UPDATE public.crop_stage_master
   SET das_min = 45, das_max = 135, updated_at = now()
 WHERE id = '2e3dc76d-2e29-48a5-b44e-3852d0272177'
   AND crop_code = 'sugarcane' AND stage_code = 'SUGARCANE_VEGETATIVE' AND stage_node_type = 'alias'
   AND das_min = 60 AND das_max = 120;

-- 1. GERMINATION 0-44
UPDATE public.crop_stage_master
   SET das_min = 0, das_max = 44,
       stage_description = 'Setts sprouting. Window 0-44 days after planting: upper bound inferred from MPKV Rec. 5 (2019-20) suru tillering start at 45 DAP; ICAR-SBI/TNAU give 0-35 for the tropical zone.',
       updated_at = now()
 WHERE id = 'aece3e65-e9ff-4da4-8aa7-fa63f67062ce'
   AND crop_code = 'sugarcane' AND stage_code = 'SUGARCANE_GERMINATION'
   AND das_min = 15 AND das_max = 30;

-- 4c. Pointers and graph edges that referenced MATURATION now reference MATURITY
UPDATE public.crop_stage_master SET next_stage_id = 'fe87b3bb-d29a-49a3-aaff-170f5b748256', updated_at = now()
 WHERE id = 'cdf57c19-a2f3-4c4f-a865-4bae435e7ea3' AND next_stage_id = 'af6e3c43-73a5-4bc4-a682-8b533a0d2295';
UPDATE public.crop_stage_master SET prev_stage_id = 'fe87b3bb-d29a-49a3-aaff-170f5b748256', updated_at = now()
 WHERE id = 'cc1e848b-1ced-48ac-b8c6-fe1e07880f16' AND prev_stage_id = 'af6e3c43-73a5-4bc4-a682-8b533a0d2295';
UPDATE public.crop_stage_graph SET to_stage_id = 'fe87b3bb-d29a-49a3-aaff-170f5b748256'
 WHERE crop_code = 'sugarcane' AND to_stage_id = 'af6e3c43-73a5-4bc4-a682-8b533a0d2295';
UPDATE public.crop_stage_graph SET from_stage_id = 'fe87b3bb-d29a-49a3-aaff-170f5b748256'
 WHERE crop_code = 'sugarcane' AND from_stage_id = 'af6e3c43-73a5-4bc4-a682-8b533a0d2295';

-- 5. Stage-transition rules (source 'derived:crop_stage_master.das_min') follow the new windows,
--    and the three rules into / out of MATURATION now run through MATURITY.
UPDATE public.stage_transition_conditions SET trigger_config = jsonb_set(trigger_config, '{min}', '45'::jsonb), updated_at = now()
 WHERE id = 'a9242da3-0f64-4510-ad14-ccb79eda2558' AND crop_code = 'sugarcane' AND trigger_type = 'das' AND trigger_config->>'min' = '60';
UPDATE public.stage_transition_conditions SET trigger_config = jsonb_set(trigger_config, '{min}', '136'::jsonb), updated_at = now()
 WHERE id = 'bfcecd5f-2b12-4671-bc9e-a66d9d4142ca' AND crop_code = 'sugarcane' AND trigger_type = 'das' AND trigger_config->>'min' = '120';
UPDATE public.stage_transition_conditions SET trigger_config = jsonb_set(trigger_config, '{min}', '301'::jsonb), updated_at = now()
 WHERE id = '1e86658e-9f26-4086-a046-a7ef774697d2' AND crop_code = 'sugarcane' AND trigger_type = 'das' AND trigger_config->>'min' = '270';
UPDATE public.stage_transition_conditions
   SET to_stage_uuid = 'fe87b3bb-d29a-49a3-aaff-170f5b748256',
       trigger_config = CASE trigger_type
         WHEN 'event' THEN jsonb_set(trigger_config, '{event_type}', '"SUGARCANE_MATURITY"'::jsonb)
         WHEN 'morphology_stage' THEN jsonb_set(jsonb_set(trigger_config, '{stage_code}', '"SUGARCANE_MATURITY"'::jsonb), '{stage_uuid}', '"fe87b3bb-d29a-49a3-aaff-170f5b748256"'::jsonb)
         ELSE trigger_config END,
       updated_at = now()
 WHERE crop_code = 'sugarcane' AND to_stage_uuid = 'af6e3c43-73a5-4bc4-a682-8b533a0d2295';
UPDATE public.stage_transition_conditions SET from_stage_uuid = 'fe87b3bb-d29a-49a3-aaff-170f5b748256', updated_at = now()
 WHERE crop_code = 'sugarcane' AND from_stage_uuid = 'af6e3c43-73a5-4bc4-a682-8b533a0d2295';

-- 6. Lands and tasks currently standing on MATURATION / RIPENING move to MATURITY (same stage, its
--    published name). Nothing else on those rows changes.
UPDATE public.lands SET stage_uuid = 'fe87b3bb-d29a-49a3-aaff-170f5b748256', updated_at = now()
 WHERE stage_uuid IN ('af6e3c43-73a5-4bc4-a682-8b533a0d2295', 'd1d6dc55-d368-4aee-bc85-71dcaf8c6f21');
UPDATE public.schedule_tasks SET stage_uuid = 'fe87b3bb-d29a-49a3-aaff-170f5b748256', updated_at = now()
 WHERE stage_uuid IN ('af6e3c43-73a5-4bc4-a682-8b533a0d2295', 'd1d6dc55-d368-4aee-bc85-71dcaf8c6f21');
