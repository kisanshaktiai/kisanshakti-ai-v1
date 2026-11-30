-- ═══════════════════════════════════════════════════════════════════════════
-- STAGED_20261130121000_sugarcane_stage_heights_DRAFT.sql
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- STATUS: DRAFT FOR THE AGRONOMIST'S SIGN-OFF. NOT APPLIED. DO NOT APPLY AS IT
-- IS — the numbers below must first be checked against the papers and against
-- the field, and changed where the agronomist disagrees.
--
-- What it would do: fill expected_height_cm_min / expected_height_cm_max on the
-- sugarcane rows of crop_stage_master (plant crop, sett_planted lane) that are
-- empty today. Only rice has these columns filled at present.
--
-- THIS IS NOT ONLY FOR THE DRAWING. These two columns are read by:
--   * resolve_crop_phenology (database): returns them with the land's stage,
--     unless the variety has its own values (variety values come first).
--   * ai-agriculture-chat/decision/morphology-reconciler.ts (Decision Brain):
--     compares a reported plant_height_cm with this band. A band that is too
--     narrow would make a healthy crop look out of stage.
--   * Land page (CropStageFigure) and Crop growth page (CropStage3D): size of
--     the drawn plant, the cm scale and the "about N cm tall" line.
-- Because of the second reader the bands are kept WIDE: lowest and highest
-- figure found across varieties and treatments, not an average.
--
-- Where the figures come from (as read from the PDFs by an automated reader on
-- 2026-11-30 — verify each figure in the paper before sign-off):
--   [A] Bhavana S., Kumar M.V., Bindu G.S.M., Reddy D.V.V. (2017). Study on
--       morpho-physiological characters in different clones of sugarcane.
--       Int. J. Curr. Microbiol. App. Sci. 6(11): 205-217. Basanthpur-Mamidigi,
--       Medak, Telangana. 12 varieties. Height = base to top fully opened leaf
--       of the main shoot. Lowest to highest variety:
--         90 DAP 55.0-102.3 | 120 DAP 89.3-132.9 | 150 DAP 105.8-148.3 |
--         240 DAP 149.6-199.6 | harvest 256.1-338.3   (Co 86032: 96.1, 128.2,
--         144.4, 184.9, 322.1)
--   [B] Bhargavi T. et al. (2024). Influence of soil health management
--       practices on growth and yield of sugarcane plant-ratoon system under
--       different planting methods. Int. J. Res. Agron. 7(9): 422-427.
--       RARS Anakapalle, Andhra Pradesh. Variety 2009 A 252. Method of
--       measuring height not stated. Lowest to highest treatment:
--         plant crop  60 DAP 28.3-30.5 | 120 DAP 96.8-107.8 |
--                     180 DAP 184.9-203.1 | 240 DAP 232.9-260.3
--         ratoon      60 DAR 33.0-37.4 | 120 DAR 87.7-102.0 |
--                     180 DAR 155.0-176.8 | 240 DAR 212.3-232.7
--   NOT USED: two Punjab-type trials report 400-427 cm at 180-240 DAP, measured
--   base to LEAF TIP (seen only in search summaries, tables not read). They
--   measure a different thing, so they are left out; say if leaf-tip height is
--   what the app should show.
--
-- Proposed bands (cm) and the figures behind each:
--   SUGARCANE_TILLERING     60-119 DAS   28 - 133   [B] 60 DAP low .. [A] 120 DAP high
--   SUGARCANE_GRAND_GROWTH  120-240 DAS  89 - 260   [A] 120 DAP low .. [B] 240 DAP high
--   SUGARCANE_MATURATION    270-360 DAS  150 - 338  [A] 240 DAP low .. [A] harvest high
--   SUGARCANE_HARVEST       300-390 DAS  256 - 338  [A] harvest low .. high
-- LEFT EMPTY, no figure found: germination (15-30), early_growth and seedling
-- (15-60), and the whole ratoon lane (figures in [B] start at 60 DAR, the
-- ratoon stage rows start at day 0 and 15). The agronomist should author these.
-- Neither source is from Maharashtra; no MPKV / VSI figure by crop age was found.
--
-- Alias rows (vegetative, early_tillering, cane_formation, ripening, maturity…)
-- take the band of the stage they point to through canonical_stage_id, so one
-- stage never shows two different bands.
--
-- Safe to run again: only rows where both columns are empty are written.
-- Rollback: set both columns back to NULL on crop_code = 'sugarcane'.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. The four biological stages that have a published figure.
update public.crop_stage_master s
   set expected_height_cm_min = v.h_min,
       expected_height_cm_max = v.h_max
  from (values
    ('SUGARCANE_TILLERING',     28::numeric, 133::numeric),
    ('SUGARCANE_GRAND_GROWTH',  89::numeric, 260::numeric),
    ('SUGARCANE_MATURATION',   150::numeric, 338::numeric),
    ('SUGARCANE_HARVEST',      256::numeric, 338::numeric)
  ) as v(stage_code, h_min, h_max)
 where s.crop_code = 'sugarcane'
   and s.stage_code = v.stage_code
   and s.is_active
   and s.expected_height_cm_min is null
   and s.expected_height_cm_max is null;

-- 2. Alias rows take the band of the stage they point to.
update public.crop_stage_master a
   set expected_height_cm_min = c.expected_height_cm_min,
       expected_height_cm_max = c.expected_height_cm_max
  from public.crop_stage_master c
 where a.crop_code = 'sugarcane'
   and a.canonical_stage_id = c.id
   and a.id <> c.id
   and a.is_active
   and a.expected_height_cm_min is null
   and a.expected_height_cm_max is null
   and c.expected_height_cm_max is not null;

-- Check after applying: every active sugarcane row with its band.
select stage_code, cultivation_method, crop_cycle, das_min, das_max, stage_node_type,
       expected_height_cm_min, expected_height_cm_max
  from public.crop_stage_master
 where crop_code = 'sugarcane' and is_active
 order by cultivation_method, crop_cycle, das_min, das_max;
