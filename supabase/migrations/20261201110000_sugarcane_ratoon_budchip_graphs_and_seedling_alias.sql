-- 2026-12-01 — Sugarcane: ratoon cycle and bud-chip (settling) nursery get a full stage graph;
-- "seedling" / "early growth" stop being counted as field stages.
--
-- Evidence (all rows below are also written to crop_stage_research with their source):
--   ICAR-SBI Coimbatore, Schedule of Operations / Ratoon Management: ratoon irrigated by growth
--     phase 1-35, 35-90, 91-250, 251-360 days after ratoon initiation; harvest after 11 months.
--   IGIDR WP-2013-011 (MPKV data): ratoon crop duration about 12 months in Maharashtra.
--   VSI Pune, Bulletin 21(4) 2021: stubble shaving, trash mulching, off-barring, gap filling and the
--     basal dose within 15 days of the previous harvest.
--   MPKV Rahuri, Sugarcane recommendations 2020, Rec. 33 (2011-12): ratoon fertiliser dose 1 at
--     ratooning (within 15 days), dose 2 at 135 days.
--   MPKV Rec. 10 (2017-18): poly-tray settlings transplanted at 30-35 days; Rec. 6 (2019-20):
--     nursery-planted suru crop-coefficient table counts 0-360 days from field planting
--     (= transplanting), i.e. the field clock of a transplanted crop starts at transplanting.
--   ICRISAT-WWF SSI manual 2009: bud-chip seedlings transplanted at 25-35 days; the germination
--     period is spent in the nursery.
--   No ICAR/MPKV/VSI source names phenological stage windows for a peninsular ratoon, and none
--     publishes a shifted stage table for transplanted settlings. The windows below are therefore
--     DERIVED and say so in stage_description: ratoon phases = the ICAR-SBI operation bands;
--     settling field phases = the MPKV suru windows counted from transplanting (MPKV Rec. 6), with
--     "establishment" standing where sett germination would be.
--   No ICAR/MPKV/TNAU source uses "seedling" or "early growth" as a field phase of sett cane
--     (the first phase is germination). Both rows become aliases of GERMINATION; the 29 active
--     rules tagged only {seedling} gain the germination tag so they keep anchoring (their
--     crop_age_days bounds are untouched).
--
-- Structure:
--   * ratoon stages live under cultivation_method 'ratoon' (cultivation_method_master row,
--     propagation ratoon_stubble, already linked to sugarcane in crop_cultivation_methods). The
--     three existing ratoon rows move from 'sett_planted' to 'ratoon' (unique key is
--     crop_code+growth_stage+cultivation_method, so 'harvest' etc. can exist once per method).
--   * settling stages live under 'bud_chip_nursery' with das_reference 'transplanting'.
--   * every UPDATE is guarded on the live value; every INSERT is ON CONFLICT DO NOTHING; no deletes.
--   * biological windows are inserted in season order so stage_no_overlap_excl holds after each
--     statement.

-- ───────────────────────────── 0. source registry ─────────────────────────────
INSERT INTO public.knowledge_sources (source_code, title, publisher, authority_tier, source_type, url, publication_year, is_active)
VALUES ('IGIDR_WP_2013_011_SUGARCANE_YIELD_GAPS',
        'Quantification of yield gaps in different planting types of sugarcane (Working Paper WP-2013-011, uses MPKV recommendations)',
        'Indira Gandhi Institute of Development Research, Mumbai', 3, 'peer_reviewed',
        'http://www.igidr.ac.in/pdf/publication/WP-2013-011.pdf', 2013, true)
ON CONFLICT (source_code) DO NOTHING;

INSERT INTO public.knowledge_sources (source_code, title, publisher, authority_tier, source_type, url, publication_year, is_active)
VALUES ('ICRISAT_WWF_SSI_MANUAL_2009',
        'Sustainable Sugarcane Initiative (SSI): Improving Sugarcane Cultivation in India - Training Manual',
        'ICRISAT-WWF Project', 3, 'peer_reviewed',
        'https://oar.icrisat.org/5701/1/ssi_manual_low_resolution_Sugarcane_WWF.pdf', 2009, true)
ON CONFLICT (source_code) DO NOTHING;

-- ───────────────────────────── 1. evidence rows ─────────────────────────────
INSERT INTO public.crop_stage_research (crop_code, cultivation_method, crop_cycle, country_code, scope_level, region_name, stage_order, stage_name, day_reference, day_min, day_max, source_code, source_locator, source_excerpt, agreement, notes) VALUES
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Tropical / peninsular India', 1, 'Ratoon phase 1 (irrigation every 7 days)',  'ratoon_initiation', 1,   35,  'ICAR_SBI_CBE', 'Schedule of Operations - ratoon irrigation by growth phase', 'ratoon: 1-35 days irrigate every 7 days', 'single_source', 'Operation band, not a named phenological stage'),
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Tropical / peninsular India', 2, 'Ratoon phase 2 (irrigation every 10 days)', 'ratoon_initiation', 35,  90,  'ICAR_SBI_CBE', 'Schedule of Operations - ratoon irrigation by growth phase', 'ratoon: 35-90 days irrigate every 10 days', 'single_source', 'Operation band, not a named phenological stage'),
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Tropical / peninsular India', 3, 'Ratoon phase 3 (irrigation every 7 days)',  'ratoon_initiation', 91,  250, 'ICAR_SBI_CBE', 'Schedule of Operations - ratoon irrigation by growth phase', 'ratoon: 91-250 days irrigate every 7 days', 'single_source', 'Operation band, not a named phenological stage'),
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Tropical / peninsular India', 4, 'Ratoon phase 4 (irrigation every 15 days, stop 15 days before harvest)', 'ratoon_initiation', 251, 360, 'ICAR_SBI_CBE', 'Schedule of Operations - ratoon irrigation by growth phase', 'ratoon: 251-360 days irrigate every 15 days', 'single_source', 'Operation band, not a named phenological stage'),
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Tropical / peninsular India', 5, 'Ratoon harvest', 'ratoon_initiation', 330, NULL, 'ICAR_SBI_CBE', 'Ratoon Management page', 'Harvest after 11 months', 'conflicts', 'The same institute''s Schedule of Operations runs the ratoon to 360 days'),
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Maharashtra', 5, 'Ratoon crop duration', 'ratoon_initiation', 0, 365, 'IGIDR_WP_2013_011_SUGARCANE_YIELD_GAPS', 'Planting types section (MPKV recommendations)', 'ratoon crop duration about 12 months', 'conflicts', 'ICAR-SBI says 11 months'),
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Maharashtra', 0, 'Ratoon initiation operations (stubble shaving, trash mulching, off-barring, gap filling, basal dose, irrigation)', 'ratoon_initiation', 0, 15, 'VSI_PUNE', 'VSI Bulletin Vol. 21 Issue 4 (Oct-Dec 2021), ratoon management workshop recommendations', 'all operations within 15 days of harvest of the previous crop', 'agrees', NULL),
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Maharashtra', 0, 'Ratoon fertiliser dose 1 (50%) at ratooning', 'ratoon_initiation', 0, 15, 'MPKV_SUGARCANE_RECOMMENDATIONS_2020', 'Recommendation 33 (2011-12)', 'first dose within 15 days of ratooning by crowbar 10 cm from the stool', 'agrees', NULL),
 ('sugarcane', NULL, 'ratoon', 'IN', 'zone', 'Maharashtra', 6, 'Ratoon fertiliser dose 2 (50%)', 'ratoon_initiation', 135, 135, 'MPKV_SUGARCANE_RECOMMENDATIONS_2020', 'Recommendation 33 (2011-12)', 'second dose at 135 days after ratoon initiation', 'single_source', NULL),
 ('sugarcane', 'bud_chip_nursery', 'plant', 'IN', 'zone', 'Maharashtra', 0, 'Poly-tray settling nursery (transplant age)', 'nursery_sowing', 30, 35, 'MPKV_SUGARCANE_RECOMMENDATIONS_2020', 'Recommendation 10 (2017-18), pre-seasonal, Phule 0265', 'settlings raised in poly-trays transplanted at 30-35 days', 'conflicts', 'ICAR-SBI STT 25-30 d, SSI 25-35 d, MPKV polybag 45 d'),
 ('sugarcane', 'bud_chip_nursery', 'plant', 'IN', 'national', 'India', 0, 'Bud-chip seedling nursery (transplant age)', 'nursery_sowing', 25, 35, 'ICRISAT_WWF_SSI_MANUAL_2009', 'Nursery raising section', 'bud-chip seedlings transplanted at 25-35 days; the germination period is spent in the nursery', 'conflicts', NULL),
 ('sugarcane', 'bud_chip_nursery', 'plant', 'IN', 'zone', 'Maharashtra', 1, 'Nursery-planted suru crop, field clock', 'transplanting', 0, 360, 'MPKV_SUGARCANE_RECOMMENDATIONS_2020', 'Recommendation 6 (2019-20), crop-coefficient table for nursery-planted suru cane', 'days after planting counted from field planting of settlings, 0-360', 'single_source', 'No shifted stage table is published; suru stage windows applied from the transplanting date are derived')
ON CONFLICT ON CONSTRAINT crop_stage_research_row_key DO NOTHING;

-- ───────────────────────────── 2. ratoon cycle (method 'ratoon') ─────────────────────────────
-- 2a. existing ratoon rows move to the ratoon method
UPDATE public.crop_stage_master SET cultivation_method = 'ratoon', updated_at = now()
 WHERE id = '66e67c18-f703-4173-977e-8511855c73f1' AND stage_code = 'SUGARCANE_RATOON_INIT' AND cultivation_method = 'sett_planted';
UPDATE public.crop_stage_master SET cultivation_method = 'ratoon', updated_at = now()
 WHERE id = '017c05c6-45c6-46a6-b3e2-4a500170f984' AND stage_code = 'SUGARCANE_EARLY_RATOON' AND cultivation_method = 'sett_planted';
UPDATE public.crop_stage_master SET cultivation_method = 'ratoon', updated_at = now()
 WHERE id = '159c287a-c1d5-459e-9f9b-101a6008b21a' AND stage_code = 'SUGARCANE_RATOON' AND cultivation_method = 'sett_planted';

-- 2b. RATOON_INIT: the 15-day operation window (VSI 2021, MPKV Rec. 33)
UPDATE public.crop_stage_master
   SET stage_description = 'Ratoon initiation operations within 15 days of the previous harvest: stubble shaving, trash mulching, off-barring, gap filling, basal dose and irrigation (VSI Bulletin 21(4) 2021; MPKV Rec. 33, 2011-12).',
       updated_at = now()
 WHERE id = '66e67c18-f703-4173-977e-8511855c73f1' AND das_min = 0 AND das_max = 15;

-- 2c. sprouting 0-35 (biological; ICAR-SBI band 1)
UPDATE public.crop_stage_master
   SET stage_node_type = 'biological', das_min = 0, das_max = 35,
       stage_description = 'Ratoon sprouting and establishment. 0-35 days after ratoon initiation. DERIVED from the ICAR-SBI ratoon operation band 1-35 d; no source names ratoon phenological windows.',
       updated_at = now()
 WHERE id = '017c05c6-45c6-46a6-b3e2-4a500170f984' AND stage_code = 'SUGARCANE_EARLY_RATOON'
   AND stage_node_type = 'lifecycle_variant' AND das_min = 0 AND das_max = 60;

-- 2d. ratoon tillering 36-90 (biological; ICAR-SBI band 2)
UPDATE public.crop_stage_master
   SET stage_node_type = 'biological', das_min = 36, das_max = 90,
       stage_description = 'Ratoon tillering. 36-90 days after ratoon initiation. DERIVED from the ICAR-SBI ratoon operation band 35-90 d.',
       updated_at = now()
 WHERE id = '159c287a-c1d5-459e-9f9b-101a6008b21a' AND stage_code = 'SUGARCANE_RATOON'
   AND stage_node_type = 'lifecycle_variant' AND das_min = 15 AND das_max = 120;

-- 2e. new ratoon rows: grand growth 91-250, maturity 251-330, harvest 330-365 (concurrent), post-harvest
INSERT INTO public.crop_stage_master (id, crop_code, crop_cycle, cultivation_method, stage_code, growth_stage, das_min, das_max, das_reference, clock_reference, stage_node_type, reference_system, is_concurrent_window, expected_ndvi_min, expected_ndvi_max, stage_description)
VALUES ('a1b2c3d4-0001-4000-8000-000000000001', 'sugarcane', 'ratoon', 'ratoon', 'SUGARCANE_RATOON_GRAND_GROWTH', 'grand_growth', 91, 250, 'ratoon_initiation', 'sowing', 'biological', 'DAS', false, 0.62, 0.90,
        'Ratoon grand growth. 91-250 days after ratoon initiation. DERIVED from the ICAR-SBI ratoon operation band 91-250 d. NDVI band copied from the plant crop.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.crop_stage_master (id, crop_code, crop_cycle, cultivation_method, stage_code, growth_stage, das_min, das_max, das_reference, clock_reference, stage_node_type, reference_system, is_concurrent_window, expected_ndvi_min, expected_ndvi_max, stage_description)
VALUES ('a1b2c3d4-0001-4000-8000-000000000002', 'sugarcane', 'ratoon', 'ratoon', 'SUGARCANE_RATOON_MATURITY', 'maturity', 251, 330, 'ratoon_initiation', 'sowing', 'biological', 'DAS', false, 0.50, 0.78,
        'Ratoon maturity. 251-330 days after ratoon initiation. DERIVED: ICAR-SBI band 251-360 d, harvest after 11 months (ICAR-SBI) to 12 months (IGIDR/MPKV). NDVI band copied from the plant crop.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.crop_stage_master (id, crop_code, crop_cycle, cultivation_method, stage_code, growth_stage, das_min, das_max, das_reference, clock_reference, stage_node_type, reference_system, is_concurrent_window, expected_ndvi_min, expected_ndvi_max, stage_description)
VALUES ('a1b2c3d4-0001-4000-8000-000000000003', 'sugarcane', 'ratoon', 'ratoon', 'SUGARCANE_RATOON_HARVEST', 'harvest', 330, 365, 'ratoon_initiation', 'sowing', 'biological', 'DAS', true, 0.35, 0.65,
        'Ratoon harvest. 11 months (ICAR-SBI Ratoon Management) to 12 months (IGIDR WP-2013-011, MPKV data) after ratoon initiation.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.crop_stage_master (id, crop_code, crop_cycle, cultivation_method, stage_code, growth_stage, das_min, das_max, das_reference, clock_reference, stage_node_type, reference_system, is_concurrent_window, stage_description)
VALUES ('a1b2c3d4-0001-4000-8000-000000000004', 'sugarcane', 'ratoon', 'ratoon', 'SUGARCANE_RATOON_POST_HARVEST', 'post_harvest', 365, 380, 'ratoon_initiation', 'sowing', 'operational', 'DAS', true,
        'After the ratoon harvest: trash management and the decision to keep a further ratoon or plant afresh.')
ON CONFLICT (id) DO NOTHING;

-- 2f. prev/next chain for the ratoon cycle
UPDATE public.crop_stage_master SET next_stage_id = '017c05c6-45c6-46a6-b3e2-4a500170f984', updated_at = now()
 WHERE id = '66e67c18-f703-4173-977e-8511855c73f1' AND next_stage_id IS DISTINCT FROM '017c05c6-45c6-46a6-b3e2-4a500170f984';
UPDATE public.crop_stage_master SET prev_stage_id = '66e67c18-f703-4173-977e-8511855c73f1', next_stage_id = '159c287a-c1d5-459e-9f9b-101a6008b21a', updated_at = now()
 WHERE id = '017c05c6-45c6-46a6-b3e2-4a500170f984' AND (prev_stage_id IS DISTINCT FROM '66e67c18-f703-4173-977e-8511855c73f1' OR next_stage_id IS DISTINCT FROM '159c287a-c1d5-459e-9f9b-101a6008b21a');
UPDATE public.crop_stage_master SET prev_stage_id = '017c05c6-45c6-46a6-b3e2-4a500170f984', next_stage_id = 'a1b2c3d4-0001-4000-8000-000000000001', updated_at = now()
 WHERE id = '159c287a-c1d5-459e-9f9b-101a6008b21a' AND (prev_stage_id IS DISTINCT FROM '017c05c6-45c6-46a6-b3e2-4a500170f984' OR next_stage_id IS DISTINCT FROM 'a1b2c3d4-0001-4000-8000-000000000001');
UPDATE public.crop_stage_master SET prev_stage_id = '159c287a-c1d5-459e-9f9b-101a6008b21a', next_stage_id = 'a1b2c3d4-0001-4000-8000-000000000002', updated_at = now()
 WHERE id = 'a1b2c3d4-0001-4000-8000-000000000001' AND (prev_stage_id IS NULL OR next_stage_id IS NULL);
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0001-4000-8000-000000000001', next_stage_id = 'a1b2c3d4-0001-4000-8000-000000000003', updated_at = now()
 WHERE id = 'a1b2c3d4-0001-4000-8000-000000000002' AND (prev_stage_id IS NULL OR next_stage_id IS NULL);
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0001-4000-8000-000000000002', next_stage_id = 'a1b2c3d4-0001-4000-8000-000000000004', updated_at = now()
 WHERE id = 'a1b2c3d4-0001-4000-8000-000000000003' AND (prev_stage_id IS NULL OR next_stage_id IS NULL);
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0001-4000-8000-000000000003', updated_at = now()
 WHERE id = 'a1b2c3d4-0001-4000-8000-000000000004' AND prev_stage_id IS NULL;

-- 2g. the old graph edge RATOON_INIT -> plant TILLERING is retired in favour of the ratoon chain
UPDATE public.crop_stage_graph SET to_stage_id = '017c05c6-45c6-46a6-b3e2-4a500170f984', cultivation_method = 'ratoon', crop_cycle = 'ratoon', notes = coalesce(notes,'') || ' [2026-12-01: repointed from plant TILLERING to EARLY_RATOON]'
 WHERE crop_code = 'sugarcane' AND from_stage_id = '66e67c18-f703-4173-977e-8511855c73f1' AND to_stage_id = '5f1b6115-bb90-4053-9e2d-91b0ede9065b';
INSERT INTO public.crop_stage_graph (crop_code, from_stage_id, to_stage_id, edge_type, crop_cycle, cultivation_method, confidence, notes)
SELECT 'sugarcane', f, t, 'STAGE_PRECEDES', 'ratoon', 'ratoon', 0.7, 'derived from ICAR-SBI ratoon operation bands (2026-12-01)'
  FROM (VALUES
    ('017c05c6-45c6-46a6-b3e2-4a500170f984'::uuid, '159c287a-c1d5-459e-9f9b-101a6008b21a'::uuid),
    ('159c287a-c1d5-459e-9f9b-101a6008b21a'::uuid, 'a1b2c3d4-0001-4000-8000-000000000001'::uuid),
    ('a1b2c3d4-0001-4000-8000-000000000001'::uuid, 'a1b2c3d4-0001-4000-8000-000000000002'::uuid),
    ('a1b2c3d4-0001-4000-8000-000000000002'::uuid, 'a1b2c3d4-0001-4000-8000-000000000003'::uuid),
    ('a1b2c3d4-0001-4000-8000-000000000003'::uuid, 'a1b2c3d4-0001-4000-8000-000000000004'::uuid)) AS e(f, t)
 WHERE NOT EXISTS (SELECT 1 FROM public.crop_stage_graph g WHERE g.from_stage_id = e.f AND g.to_stage_id = e.t);

-- 2h. day-count transitions (same shape as the existing derived rows)
UPDATE public.stage_transition_conditions SET trigger_config = jsonb_set(trigger_config, '{min}', '36'::jsonb), updated_at = now()
 WHERE id = '5f580611-1667-4916-83ac-95bee6a51ebe' AND trigger_type = 'das' AND trigger_config->>'min' = '15';
INSERT INTO public.stage_transition_conditions (id, crop_code, crop_cycle, from_stage_uuid, to_stage_uuid, trigger_type, trigger_config, priority, source)
VALUES
 ('b1b2c3d4-0001-4000-8000-000000000001', 'sugarcane', 'ratoon', '159c287a-c1d5-459e-9f9b-101a6008b21a', 'a1b2c3d4-0001-4000-8000-000000000001', 'das', '{"min": 91}',  50, 'derived:crop_stage_master.das_min'),
 ('b1b2c3d4-0001-4000-8000-000000000002', 'sugarcane', 'ratoon', 'a1b2c3d4-0001-4000-8000-000000000001', 'a1b2c3d4-0001-4000-8000-000000000002', 'das', '{"min": 251}', 50, 'derived:crop_stage_master.das_min'),
 ('b1b2c3d4-0001-4000-8000-000000000003', 'sugarcane', 'ratoon', 'a1b2c3d4-0001-4000-8000-000000000002', 'a1b2c3d4-0001-4000-8000-000000000003', 'das', '{"min": 330}', 50, 'derived:crop_stage_master.das_min')
ON CONFLICT (id) DO NOTHING;

-- ───────────────────────────── 3. bud-chip / settling nursery (method 'bud_chip_nursery') ─────────────────────────────
-- 3a. nursery 0-35 on the nursery clock (MPKV Rec. 10: 30-35 d; SSI: 25-35 d)
UPDATE public.crop_stage_master
   SET das_max = 35, clock_reference = 'nursery_sowing',
       stage_description = 'Single-bud settlings raised in poly-trays, 0-35 days from setting the bud chips. Transplant at 30-35 days (MPKV Rec. 10, 2017-18); SSI manual 25-35 days.',
       updated_at = now()
 WHERE id = 'e31c74fc-c581-430e-b0f9-d47e2652baad' AND stage_code = 'SUGARCANE_SETTLING_NURSERY' AND das_min = 0 AND das_max = 30;

-- 3b. field stages counted from transplanting (MPKV Rec. 6 field clock; suru windows from Rec. 5)
INSERT INTO public.crop_stage_master (id, crop_code, crop_cycle, cultivation_method, stage_code, growth_stage, das_min, das_max, das_reference, clock_reference, stage_node_type, reference_system, is_concurrent_window, expected_ndvi_min, expected_ndvi_max, stage_description) VALUES
 ('a1b2c3d4-0002-4000-8000-000000000001', 'sugarcane', 'plant', 'bud_chip_nursery', 'SUGARCANE_BC_TRANSPLANTING', 'transplanting', 30, 35, 'nursery_sowing', 'nursery_sowing', 'operational', 'DAS', false, NULL, NULL,
  'Transplant the settlings into the field at 30-35 days of nursery age (MPKV Rec. 10, 2017-18).'),
 ('a1b2c3d4-0002-4000-8000-000000000002', 'sugarcane', 'plant', 'bud_chip_nursery', 'SUGARCANE_BC_ESTABLISHMENT', 'establishment', 0, 44, 'transplanting', 'transplanting', 'biological', 'DAS', false, 0.15, 0.35,
  'Settling establishment after transplanting, 0-44 days. DERIVED: the field clock of nursery-planted cane starts at transplanting (MPKV Rec. 6, 2019-20); the window spans the days before MPKV tillering (45 DAP). Germination happened in the nursery (SSI manual).'),
 ('a1b2c3d4-0002-4000-8000-000000000003', 'sugarcane', 'plant', 'bud_chip_nursery', 'SUGARCANE_BC_TILLERING', 'tillering', 45, 135, 'transplanting', 'transplanting', 'biological', 'DAS', false, 0.35, 0.65,
  'Tillering, 45-135 days after transplanting. MPKV Rec. 5 (2019-20) suru window applied from the transplanting date (MPKV Rec. 6 field clock) - DERIVED, no shifted table is published.'),
 ('a1b2c3d4-0002-4000-8000-000000000004', 'sugarcane', 'plant', 'bud_chip_nursery', 'SUGARCANE_BC_GRAND_GROWTH', 'grand_growth', 136, 300, 'transplanting', 'transplanting', 'biological', 'DAS', false, 0.62, 0.90,
  'Grand growth, 136-300 days after transplanting. MPKV Rec. 5 window applied from the transplanting date - DERIVED.'),
 ('a1b2c3d4-0002-4000-8000-000000000005', 'sugarcane', 'plant', 'bud_chip_nursery', 'SUGARCANE_BC_MATURITY', 'maturity', 301, 360, 'transplanting', 'transplanting', 'biological', 'DAS', false, 0.50, 0.78,
  'Maturity, 301-360 days after transplanting. MPKV Rec. 5 window applied from the transplanting date - DERIVED.'),
 ('a1b2c3d4-0002-4000-8000-000000000006', 'sugarcane', 'plant', 'bud_chip_nursery', 'SUGARCANE_BC_HARVEST', 'harvest', 330, 390, 'transplanting', 'transplanting', 'biological', 'DAS', true, 0.35, 0.65,
  'Harvest window for the settling-planted crop, 330-390 days after transplanting (suru 12 months, MPKV; same span as the sett-planted harvest row).'),
 ('a1b2c3d4-0002-4000-8000-000000000007', 'sugarcane', 'plant', 'bud_chip_nursery', 'SUGARCANE_BC_POST_HARVEST', 'post_harvest', 365, 380, 'transplanting', 'transplanting', 'operational', 'DAS', true, NULL, NULL,
  'Immediately after harvest.')
ON CONFLICT (id) DO NOTHING;

UPDATE public.crop_stage_master SET next_stage_id = 'a1b2c3d4-0002-4000-8000-000000000001', updated_at = now()
 WHERE id = 'e31c74fc-c581-430e-b0f9-d47e2652baad' AND next_stage_id IS NULL;
UPDATE public.crop_stage_master SET prev_stage_id = 'e31c74fc-c581-430e-b0f9-d47e2652baad', next_stage_id = 'a1b2c3d4-0002-4000-8000-000000000002', updated_at = now()
 WHERE id = 'a1b2c3d4-0002-4000-8000-000000000001' AND prev_stage_id IS NULL;
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0002-4000-8000-000000000001', next_stage_id = 'a1b2c3d4-0002-4000-8000-000000000003', updated_at = now()
 WHERE id = 'a1b2c3d4-0002-4000-8000-000000000002' AND prev_stage_id IS NULL;
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0002-4000-8000-000000000002', next_stage_id = 'a1b2c3d4-0002-4000-8000-000000000004', updated_at = now()
 WHERE id = 'a1b2c3d4-0002-4000-8000-000000000003' AND prev_stage_id IS NULL;
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0002-4000-8000-000000000003', next_stage_id = 'a1b2c3d4-0002-4000-8000-000000000005', updated_at = now()
 WHERE id = 'a1b2c3d4-0002-4000-8000-000000000004' AND prev_stage_id IS NULL;
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0002-4000-8000-000000000004', next_stage_id = 'a1b2c3d4-0002-4000-8000-000000000006', updated_at = now()
 WHERE id = 'a1b2c3d4-0002-4000-8000-000000000005' AND prev_stage_id IS NULL;
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0002-4000-8000-000000000005', next_stage_id = 'a1b2c3d4-0002-4000-8000-000000000007', updated_at = now()
 WHERE id = 'a1b2c3d4-0002-4000-8000-000000000006' AND prev_stage_id IS NULL;
UPDATE public.crop_stage_master SET prev_stage_id = 'a1b2c3d4-0002-4000-8000-000000000006', updated_at = now()
 WHERE id = 'a1b2c3d4-0002-4000-8000-000000000007' AND prev_stage_id IS NULL;

INSERT INTO public.crop_stage_graph (crop_code, from_stage_id, to_stage_id, edge_type, crop_cycle, cultivation_method, confidence, notes)
SELECT 'sugarcane', f, t, 'STAGE_PRECEDES', 'plant', 'bud_chip_nursery', 0.7, 'MPKV suru windows counted from transplanting (2026-12-01)'
  FROM (VALUES
    ('e31c74fc-c581-430e-b0f9-d47e2652baad'::uuid, 'a1b2c3d4-0002-4000-8000-000000000001'::uuid),
    ('a1b2c3d4-0002-4000-8000-000000000001'::uuid, 'a1b2c3d4-0002-4000-8000-000000000002'::uuid),
    ('a1b2c3d4-0002-4000-8000-000000000002'::uuid, 'a1b2c3d4-0002-4000-8000-000000000003'::uuid),
    ('a1b2c3d4-0002-4000-8000-000000000003'::uuid, 'a1b2c3d4-0002-4000-8000-000000000004'::uuid),
    ('a1b2c3d4-0002-4000-8000-000000000004'::uuid, 'a1b2c3d4-0002-4000-8000-000000000005'::uuid),
    ('a1b2c3d4-0002-4000-8000-000000000005'::uuid, 'a1b2c3d4-0002-4000-8000-000000000006'::uuid),
    ('a1b2c3d4-0002-4000-8000-000000000006'::uuid, 'a1b2c3d4-0002-4000-8000-000000000007'::uuid)) AS e(f, t)
 WHERE NOT EXISTS (SELECT 1 FROM public.crop_stage_graph g WHERE g.from_stage_id = e.f AND g.to_stage_id = e.t);

INSERT INTO public.stage_transition_conditions (id, crop_code, crop_cycle, from_stage_uuid, to_stage_uuid, trigger_type, trigger_config, priority, source)
VALUES
 ('b1b2c3d4-0002-4000-8000-000000000001', 'sugarcane', 'plant', 'a1b2c3d4-0002-4000-8000-000000000002', 'a1b2c3d4-0002-4000-8000-000000000003', 'dat', '{"min": 45}',  50, 'derived:crop_stage_master.das_min'),
 ('b1b2c3d4-0002-4000-8000-000000000002', 'sugarcane', 'plant', 'a1b2c3d4-0002-4000-8000-000000000003', 'a1b2c3d4-0002-4000-8000-000000000004', 'dat', '{"min": 136}', 50, 'derived:crop_stage_master.das_min'),
 ('b1b2c3d4-0002-4000-8000-000000000003', 'sugarcane', 'plant', 'a1b2c3d4-0002-4000-8000-000000000004', 'a1b2c3d4-0002-4000-8000-000000000005', 'dat', '{"min": 301}', 50, 'derived:crop_stage_master.das_min'),
 ('b1b2c3d4-0002-4000-8000-000000000004', 'sugarcane', 'plant', 'a1b2c3d4-0002-4000-8000-000000000005', 'a1b2c3d4-0002-4000-8000-000000000006', 'dat', '{"min": 330}', 50, 'derived:crop_stage_master.das_min')
ON CONFLICT (id) DO NOTHING;

-- ───────────────────────────── 4. seedling / early growth become aliases of germination ─────────────────────────────
UPDATE public.crop_stage_master
   SET stage_node_type = 'alias', canonical_stage_id = 'aece3e65-e9ff-4da4-8aa7-fa63f67062ce', das_min = 0, das_max = 44,
       stage_description = 'Alias of SUGARCANE_GERMINATION: no ICAR/MPKV/TNAU source uses "early growth" as a field phase of sett cane.', updated_at = now()
 WHERE id = '6df1b3c9-1cf2-49eb-992e-00962f891f2a' AND stage_code = 'SUGARCANE_EARLY_GROWTH' AND stage_node_type = 'lifecycle_variant';
UPDATE public.crop_stage_master
   SET stage_node_type = 'alias', canonical_stage_id = 'aece3e65-e9ff-4da4-8aa7-fa63f67062ce', das_min = 0, das_max = 44,
       stage_description = 'Alias of SUGARCANE_GERMINATION: "seedling" applies to nursery settlings, not to a sett-planted field phase.', updated_at = now()
 WHERE id = 'd2243f41-14a8-40e9-910e-c2c9515d9cfc' AND stage_code = 'SUGARCANE_SEEDLING' AND stage_node_type = 'lifecycle_variant';

-- rules tagged only {seedling} (no other anchoring tag) gain 'germination' so they keep a stage anchor
UPDATE public.decision_rules
   SET stage_applicable = array_append(stage_applicable, 'germination'), updated_at = now()
 WHERE crop_code = 'sugarcane' AND is_active
   AND stage_applicable @> ARRAY['seedling']
   AND NOT (stage_applicable && ARRAY['germination','tillering','grand_growth','maturity','planting']);

-- transitions through EARLY_GROWTH / SEEDLING: the germination -> tillering step now runs direct
UPDATE public.stage_transition_conditions SET is_active = false, updated_at = now()
 WHERE crop_code = 'sugarcane' AND is_active
   AND (to_stage_uuid IN ('6df1b3c9-1cf2-49eb-992e-00962f891f2a','d2243f41-14a8-40e9-910e-c2c9515d9cfc'));
UPDATE public.stage_transition_conditions SET from_stage_uuid = 'aece3e65-e9ff-4da4-8aa7-fa63f67062ce', updated_at = now()
 WHERE crop_code = 'sugarcane' AND from_stage_uuid = 'd2243f41-14a8-40e9-910e-c2c9515d9cfc' AND to_stage_uuid = '5f1b6115-bb90-4053-9e2d-91b0ede9065b';

-- lands / tasks standing on the two alias rows move to GERMINATION
UPDATE public.lands SET stage_uuid = 'aece3e65-e9ff-4da4-8aa7-fa63f67062ce', updated_at = now()
 WHERE stage_uuid IN ('6df1b3c9-1cf2-49eb-992e-00962f891f2a','d2243f41-14a8-40e9-910e-c2c9515d9cfc');
UPDATE public.schedule_tasks SET stage_uuid = 'aece3e65-e9ff-4da4-8aa7-fa63f67062ce', updated_at = now()
 WHERE stage_uuid IN ('6df1b3c9-1cf2-49eb-992e-00962f891f2a','d2243f41-14a8-40e9-910e-c2c9515d9cfc');
