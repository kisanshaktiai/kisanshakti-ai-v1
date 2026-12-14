-- ROLLBACK for 20261203163404_crop_schedules_crop_id.sql — run ONLY if that step must be undone.
-- Nothing is deleted (owner rule: no deleting functions or data in the shared project):
--   * the fill trigger is switched off, so schedule writes behave exactly as before the step;
--   * crop_schedules.crop_id, its index and the two functions stay in place, unused by anything.
-- Idempotent.

ALTER TABLE public.crop_schedules DISABLE TRIGGER trg_crop_schedules_fill_crop_id;
