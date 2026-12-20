-- Wheat, Maharashtra: approve the two dose rows that were waiting for the generator.
-- Both values were checked against MPKV Krishi Darshani 2026, wheat chapter, printed page 48:
--   irrigated late sown  36:24:16 kg per acre = 90:60:40 kg per hectare
--   rainfed              16:08:00 kg per acre = 40:20:0  kg per hectare
-- They stayed 'pending' only because the generator could not tell a late-sown or a rainfed crop
-- from a timely irrigated one. It now can (water regime from the land's water source; sowing
-- class from crop_sowing_window).
--
-- RUN THIS ONLY AFTER the ai-smart-schedule version with the sowing-window code is live.
--
-- LIVE EFFECT, on the next generated or regenerated wheat schedule in Maharashtra:
--   irrigated, sown 1-15 November             -> 120:60:40 (unchanged)
--   irrigated, sown 16 November - 15 December -> 90:60:40
--   irrigated, sown after 15 December         -> 90:60:40, and the schedule records that the
--                                                sowing is after the last published window
--   rainfed land                              -> 40:20:0
--   land with no usable water source          -> no fertilizer cards until the water source is
--                                                set on the land (the dose is not guessed)
-- Existing schedules do not change.
--
-- Safe to run twice. Rollback:
--   UPDATE public.fertilizer_recommendation_master SET review_status = 'pending'
--    WHERE id IN ('9a5ac70b-11d4-48a2-b354-2191e38a0a32', '86209a17-6cbe-4b93-b1dc-049708b29b90');

UPDATE public.fertilizer_recommendation_master
   SET review_status = 'approved'
 WHERE crop_code = 'wheat' AND region_code = 'IN-MH' AND review_status = 'pending'
   AND ((id = '9a5ac70b-11d4-48a2-b354-2191e38a0a32' AND cultivation_context = 'irrigated late sown' AND n_kg_ha = 90 AND p2o5_kg_ha = 60 AND k2o_kg_ha = 40)
     OR (id = '86209a17-6cbe-4b93-b1dc-049708b29b90' AND cultivation_context = 'rainfed' AND n_kg_ha = 40 AND p2o5_kg_ha = 20 AND k2o_kg_ha = 0));
