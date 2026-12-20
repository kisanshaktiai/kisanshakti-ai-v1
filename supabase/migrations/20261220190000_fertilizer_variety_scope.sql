-- Fertilizer dose by variety.
-- Some recommendations print a separate dose for one variety (sugarcane variety Co 86032 gets
-- 25 per cent more than the season dose: MPKV Krishi Darshani 2026, printed page 89, table 3 footnote).
-- fertilizer_recommendation_master had no way to say which variety a row is for.
--
-- Adds one nullable column. NULL = the row is for every variety (all existing rows).
-- LIVE EFFECT: none. No row has a variety yet, and the generator reads the column only when present.
-- Safe to run twice. No DROP.

ALTER TABLE public.fertilizer_recommendation_master
  ADD COLUMN IF NOT EXISTS variety_id uuid REFERENCES public.master_products(id);

COMMENT ON COLUMN public.fertilizer_recommendation_master.variety_id IS
  'The variety (master_products.id) this dose is printed for. NULL = every variety. Read by ai-smart-schedule (fertilizer-selection).';
