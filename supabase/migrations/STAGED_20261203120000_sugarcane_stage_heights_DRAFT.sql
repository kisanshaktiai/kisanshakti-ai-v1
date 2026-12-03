-- ═══════════════════════════════════════════════════════════════════════════
-- STAGED_20261203120000_sugarcane_stage_heights_DRAFT.sql
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- STATUS: DRAFT FOR THE AGRONOMIST'S SIGN-OFF. NOT APPLIED.
-- Replaces STAGED_20261130121000_sugarcane_stage_heights_DRAFT.sql, which was
-- written against the old stage windows. Rebuilt on 2026-12-03 against the
-- windows of migration 20261201100000_sugarcane_plant_stage_windows_mpkv.sql
-- (MPKV Rec. 5, 2019-20: tillering 45-135, grand growth 136-300, maturity
-- 301-360 days after planting; germination 0-44).
--
-- What it would do: fill expected_height_cm_min / expected_height_cm_max on the
-- sugarcane plant-cane rows (cultivation_method = 'sett_planted') that are empty
-- today, then copy each band onto the alias rows that point at that stage.
--
-- WHO READS THESE TWO COLUMNS (so the bands are kept wide, lowest to highest
-- figure across all varieties and treatments, never an average):
--   * resolve_crop_phenology (database): returns them with the land's stage,
--     unless the variety has its own values (variety values come first).
--   * ai-agriculture-chat/decision/morphology-reconciler.ts (Decision Brain):
--     compares a reported plant_height_cm with the band. A band that is too
--     narrow would make a healthy crop look out of stage.
--   * Land page (CropStageFigure) and Crop growth page (CropStage3D): size of
--     the drawn plant, the cm scale and the "about N cm tall" line.
--
-- SOURCES (each figure re-read from the paper's own table on 2026-12-03):
--   [A] Bhavana S., Vijay Kumar M., Madhu Bindu G.S., Reddy D.V.V. (2017).
--       Study on morpho-physiological characters in different clones of
--       sugarcane (Saccharum officinarum L.). Int. J. Curr. Microbiol. App. Sci.
--       6(11): 205-217. doi:10.20546/ijcmas.2017.611.025
--       ARS Basanthpur-Mamidigi, Medak, Telangana; season June 2016 - April 2017;
--       12 varieties (incl. Co 86032, Co 94008, Co C 671). Table 2. Height from
--       the base of the plant to the top fully opened leaf of the main shoot.
--       Lowest - highest variety:
--         90 days 55.01 - 102.30 | 120 days 89.31 - 132.92 |
--         150 days 105.81 - 148.33 | 240 days 149.63 - 199.57 |
--         at harvest ("after 300 DAP") 256.11 - 338.33
--   [B] Bhargavi T., Bharathalakshmi M., Prathibha Sree S., Mukunda Rao Ch.,
--       Sita Ramalakshmi Ch. (2024). Influence of soil health management
--       practices on growth and yield of sugarcane plant-ratoon system under
--       different planting methods. Int. J. Res. Agron. 7(9): 422-427.
--       doi:10.33545/2618060X.2024.v7.i9f.1566
--       RARS Anakapalle, Andhra Pradesh; variety 2009 A 252 (Naveen), planted
--       25 February 2022. Table 2. Treatment means of ten labelled plants per
--       plot (single plants vary more). Lowest - highest treatment:
--         plant  60 DAP 28.28 - 30.46 | 120 DAP 96.80 - 107.77 |
--                180 DAP 184.89 - 203.14 | 240 DAP 232.89 - 260.26
--         ratoon 60 DAR 33.04 - 37.43 | 120 DAR 87.71 - 101.96 |
--                180 DAR 154.96 - 176.83 | 240 DAR 212.31 - 232.67
--   Neither trial is from Maharashtra. No MPKV / VSI table of height by crop age
--   was found. Two Punjab-type trials report 400-427 cm measured to the LEAF
--   TIP; that is a different measure and is not used.
--
-- PROPOSED BANDS (cm), plant cane, sett_planted, with the figures inside each
-- window:
--   SUGARCANE_TILLERING     45-135   28 - 133
--       60 [B] 28.28-30.46 | 90 [A] 55.01-102.30 | 120 [A] 89.31-132.92, [B] 96.80-107.77
--   SUGARCANE_GRAND_GROWTH  136-300  106 - 260
--       150 [A] 105.81-148.33 | 180 [B] 184.89-203.14 | 240 [A] 149.63-199.57, [B] 232.89-260.26
--       NOTE: nothing was measured between day 241 and day 300. The crop keeps
--       growing there ([A] reaches 256-338 at harvest), so a healthy crop near
--       day 300 can be taller than 260. The agronomist decides whether the upper
--       bound stays at the last measured figure (260) or is raised.
--   SUGARCANE_MATURITY      301-360  256 - 338   [A] at harvest (after 300 DAP)
--   SUGARCANE_HARVEST       300-390  256 - 338   [A] at harvest (after 300 DAP)
-- LEFT EMPTY, no figure in either window:
--   SUGARCANE_GERMINATION 0-44 (and its aliases), the bud-chip nursery lane
--   (SUGARCANE_BC_*) and, unless block 3 is switched on, the ratoon lane.
--
-- Alias rows take the band of the stage they point to through
-- canonical_stage_id (VEGETATIVE, EARLY_TILLERING -> TILLERING;
-- CANE_FORMATION -> GRAND_GROWTH; MATURATION, RIPENING -> MATURITY).
--
-- Safe to run again: only rows where both columns are empty are written.
-- Rollback:
--   update public.crop_stage_master
--      set expected_height_cm_min = null, expected_height_cm_max = null
--    where crop_code = 'sugarcane';
-- No session state; no deletes.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Plant-cane biological stages with a published figure.
update public.crop_stage_master s
   set expected_height_cm_min = v.h_min,
       expected_height_cm_max = v.h_max,
       updated_at = now()
  from (values
    ('SUGARCANE_TILLERING',     28::numeric, 133::numeric),
    ('SUGARCANE_GRAND_GROWTH', 106::numeric, 260::numeric),
    ('SUGARCANE_MATURITY',     256::numeric, 338::numeric),
    ('SUGARCANE_HARVEST',      256::numeric, 338::numeric)
  ) as v(stage_code, h_min, h_max)
 where s.crop_code = 'sugarcane'
   and s.cultivation_method = 'sett_planted'
   and s.stage_code = v.stage_code
   and s.is_active
   and s.expected_height_cm_min is null
   and s.expected_height_cm_max is null;

-- 2. Alias rows take the band of the stage they point to.
update public.crop_stage_master a
   set expected_height_cm_min = c.expected_height_cm_min,
       expected_height_cm_max = c.expected_height_cm_max,
       updated_at = now()
  from public.crop_stage_master c
 where a.crop_code = 'sugarcane'
   and a.canonical_stage_id = c.id
   and a.id <> c.id
   and a.is_active
   and a.expected_height_cm_min is null
   and a.expected_height_cm_max is null
   and c.expected_height_cm_max is not null;

-- 3. OPTIONAL — ratoon lane, from [B] only (one trial, one variety). Left
--    switched off; remove the comment marks only if the agronomist accepts a
--    single-trial band.
--      SUGARCANE_RATOON               36-90    33 - 37    60 DAR [B] 33.04-37.43
--      SUGARCANE_RATOON_GRAND_GROWTH  91-250   88 - 233   120/180/240 DAR [B]
-- update public.crop_stage_master s
--    set expected_height_cm_min = v.h_min, expected_height_cm_max = v.h_max, updated_at = now()
--   from (values
--     ('SUGARCANE_RATOON',               33::numeric,  37::numeric),
--     ('SUGARCANE_RATOON_GRAND_GROWTH',  88::numeric, 233::numeric)
--   ) as v(stage_code, h_min, h_max)
--  where s.crop_code = 'sugarcane' and s.stage_code = v.stage_code and s.is_active
--    and s.expected_height_cm_min is null and s.expected_height_cm_max is null;

-- Check after applying: every active sugarcane row with its band.
select stage_code, cultivation_method, crop_cycle, das_min, das_max, stage_node_type,
       expected_height_cm_min, expected_height_cm_max
  from public.crop_stage_master
 where crop_code = 'sugarcane' and is_active
 order by cultivation_method, crop_cycle, das_min, das_max;
