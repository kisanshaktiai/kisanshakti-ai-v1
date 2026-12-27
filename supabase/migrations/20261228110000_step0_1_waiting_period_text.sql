-- STEP 0, FILE 1 of 3. RUN THIS FIRST, before the ai-agriculture-chat deploy.
--
-- Why: 14 global safety rules (GLOBAL_SAFETY_*_001) carry the same pasted paragraph. It says 30 days is the strictest
-- waiting period on sugarcane and gives 45 days for Chlorantraniliprole 18.5% SC and 21-30 days for Imidacloprid
-- 17.8% SL. The CIB&RC Major Uses list recorded in our own sugarcane rules gives 208 days and 45 days.
--
-- What: only that paragraph's wrong sentences are replaced, in action_text. All other words, columns and rows stay.
-- No DELETE, no DROP. Safe to run twice: the second run finds nothing to change.
-- Undo: rule_versions keeps the text from before this change for every rule.
-- Answers affected: chat answers that quote a global safety rule (waiting period, safety, tank mix, harvest, bees).
--
-- Left out because no value could be verified: Fipronil 5% SC alone and Thiamethoxam 25% WG on sugarcane.

UPDATE public.decision_rules
SET action_text = replace(replace(replace(action_text,
  'CHEMICAL PESTICIDE SAFETY - CONSERVATIVE VALUES: Pre-Harvest Interval (PHI): 30 days (most restrictive value among commonly used sugarcane pesticides - provides maximum safety margin).',
  'CHEMICAL PESTICIDE SAFETY: Pre-Harvest Interval (PHI): it is different for every product and crop. Use only the number of days printed on the label of that product for that crop.'),
  'these are conservative estimates, actual PHI/REI varies by specific chemical formulation.',
  'PHI and REI differ from product to product.'),
  'Common sugarcane pesticides: Fipronil 5% SC PHI=45 days, Chlorantraniliprole 18.5% SC PHI=45 days, Imidacloprid 17.8% SL PHI=21-30 days, Thiamethoxam 25% WG PHI=21 days.',
  'Example of how much it differs on sugarcane: Chlorantraniliprole 18.5% SC PHI=208 days, Imidacloprid 17.8% SL PHI=45 days.')
WHERE rule_id LIKE 'GLOBAL\_SAFETY\_%'
  AND action_text LIKE '%' || 'Fipronil 5\% SC PHI=45 days' || '%';

-- Read-only check: rows_with_old_text must be 0 and rows_with_new_text must be 14.
SELECT count(*) FILTER (WHERE action_text LIKE '%SC PHI=45 days%' OR action_text LIKE '%(PHI): 30 days%') AS rows_with_old_text,
       count(*) FILTER (WHERE action_text LIKE '%SC PHI=208 days%') AS rows_with_new_text
FROM public.decision_rules WHERE rule_id LIKE 'GLOBAL\_SAFETY\_%';
