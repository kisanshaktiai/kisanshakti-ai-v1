-- 2026-12-01 — Brinjal transplanted: count the field stages from the transplanting date.
--
-- The brinjal stage rows already record their windows as days after transplanting
-- (das_reference = 'transplanting' for TRANSPLANTING 0-6, VEGETATIVE 7-34, FLOWERING 35-49,
-- FRUITING 50-80, HARVEST 60-180; das_reference = 'nursery_sowing' for NURSERY 0-30), but every row
-- has clock_reference = 'sowing'. The generator (baseline-generator.ts, isTransplantClock) shifts a
-- stage onto the transplanting date only when clock_reference = 'transplanting', so live schedule
-- 70d1d57d placed the first vegetative nitrogen on day 7 (seedlings still in the nursery), flowering
-- 5 days after transplanting and the first picking 30 days early.
--
-- This sets clock_reference to the reference each row already declares, exactly as the rice
-- transplanted graph is set (nursery rows 'nursery_sowing', field rows 'transplanting').
-- No stage window, stage name or rule changes. Every UPDATE is guarded on the live value, so a
-- re-run changes nothing. No session state; no deletes.

UPDATE public.crop_stage_master
   SET clock_reference = 'nursery_sowing', updated_at = now()
 WHERE id = 'ee62227c-e225-4e9d-a597-c9bf497c0793'
   AND crop_code = 'brinjal' AND stage_code = 'BRINJAL_NURSERY'
   AND das_reference = 'nursery_sowing' AND clock_reference = 'sowing';

UPDATE public.crop_stage_master
   SET clock_reference = 'transplanting', updated_at = now()
 WHERE id IN ('596fb8cd-d016-4bb0-936e-5ad04be26bb8',   -- BRINJAL_TRANSPLANTING 0-6
              '44f5b483-8d69-436d-97ca-b47a82fec6c7',   -- BRINJAL_VEGETATIVE 7-34
              '5c40935d-7fe3-4946-96f5-7411016e72cd',   -- BRINJAL_FLOWERING 35-49
              'c8a9516c-bffb-4133-a91e-2860e0b7fd53',   -- BRINJAL_FRUITING 50-80
              '629ecb80-eddb-4d91-83d1-8c34e9b73769')   -- BRINJAL_HARVEST 60-180
   AND crop_code = 'brinjal' AND cultivation_method = 'transplanted'
   AND das_reference = 'transplanting' AND clock_reference = 'sowing';
