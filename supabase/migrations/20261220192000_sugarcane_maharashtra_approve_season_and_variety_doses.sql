-- Sugarcane, Maharashtra: approve the season-wise and variety-wise doses.
-- All values were checked against MPKV Krishi Darshani 2026, printed pages 89 and 94 (tables 3 and 11).
--
-- RUN THIS ONLY AFTER the ai-smart-schedule version with the season and variety selection is live.
-- With the older code the generator cannot tell these rows apart and would pick one by row id.
--
-- LIVE EFFECT on the next generated or regenerated sugarcane schedule in Maharashtra:
--   adsali plant cane        -> 400:170:170      (Co 86032: 500:212.5:212.5)
--   pre-seasonal plant cane  -> 340:170:170      (Co 86032: the same, see note)
--   suru plant cane          -> 250:115:115      (Co 86032: 312.5:145:145)
--   ratoon                   -> 250:115:115      (Co 86032: 315:145:145)
-- Note: no Co 86032 row is loaded for pre-seasonal cane. The table prints 160 kg N per acre for it,
-- which is not 25 per cent more than the season dose of 136 (that would be 170). It is not guessed.
--
-- Safe to run twice. Rollback:
--   UPDATE public.fertilizer_recommendation_master SET review_status = 'pending'
--    WHERE crop_code = 'sugarcane' AND region_code = 'IN-MH' AND cultivation_context IN
--      ('adsali plant crop','pre seasonal plant crop','adsali plant crop, variety Co 86032','suru plant crop, variety Co 86032','ratoon, variety Co 86032');

UPDATE public.fertilizer_recommendation_master
   SET review_status = 'approved'
 WHERE crop_code = 'sugarcane' AND region_code = 'IN-MH' AND review_status = 'pending'
   AND authority = 'MPKV Rahuri' AND publication_year = 2026
   AND cultivation_context IN ('adsali plant crop', 'pre seasonal plant crop',
       'adsali plant crop, variety Co 86032', 'suru plant crop, variety Co 86032', 'ratoon, variety Co 86032');
