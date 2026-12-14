-- ═══════════════════════════════════════════════════════════════════════════
-- 20261202072036_v_context_rule_window_gaps.sql
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- STATUS: APPLIED to the shared project on 2026-12-02 (migration version 20261202072036).
--
-- What it does: creates one read-only view, public.v_context_rule_window_gaps.
-- It lists every active advisory-lane rule (trigger_class CONTEXT_SCHEDULE or
-- CONTEXT_BLOCK) that the AI chat can never serve, or can serve only on some
-- of its own days, for a given kind of land (crop + cultivation method + crop
-- cycle in crop_stage_master).
--
-- It copies the chat's own matching rule (decision/context-rule-selector.ts):
--   * a rule's stage list must contain the land's stage, where the land's
--     stage is a crop_stage_master row that is not an alias and not an
--     operational row (resolve_crop_phenology never returns those);
--     'universal', 'all', 'any', '*' match every stage;
--   * when the rule has crop_age_days_min/max, the land's day must also be
--     inside them;
--   * an empty cultivation_method_applicable list matches every method.
--
-- issue values:
--   stage_never_returned     none of the rule's stages is a stage the engine
--                            can return for this kind of land (for example a
--                            rule tagged only 'sowing' or 'pre_planting')
--   day_range_outside_stage  the rule has a day range, and on some of those
--                            days the land's stage is not in the rule's list
--   day_range_clock_differs  as above, but the matched stage windows count
--                            days from another event (stage_clocks shows it,
--                            e.g. 'transplanting' or 'ratoon_initiation'),
--                            while the chat checks the rule's day range
--                            against days since sowing; live_days is then
--                            only indicative and the row needs a manual look
--
-- It changes no data and no agronomy. It reads decision_rules and
-- crop_stage_master only. No app code reads it. It is security_invoker, like
-- the other data-quality views (v_rule_stage_method_mismatch,
-- v_stage_transition_invalid), so it shows a caller only the rules that the
-- caller's own access to decision_rules already allows.
--
-- Rollback: DROP VIEW IF EXISTS public.v_context_rule_window_gaps;
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE VIEW public.v_context_rule_window_gaps
WITH (security_invoker = true) AS
WITH r AS (
  SELECT d.rule_id,
         d.trigger_class,
         lower(d.crop_code) AS crop_code,
         d.crop_age_days_min,
         d.crop_age_days_max,
         d.region_code,
         ARRAY(SELECT DISTINCT lower(x)
                 FROM unnest(coalesce(d.stage_applicable, '{}'::text[])
                             || CASE WHEN d.growth_stage IS NOT NULL THEN ARRAY[d.growth_stage] ELSE '{}'::text[] END) x
                WHERE coalesce(x, '') <> '') AS stages,
         ARRAY(SELECT lower(x) FROM unnest(coalesce(d.cultivation_method_applicable, '{}'::text[])) x) AS methods
    FROM public.decision_rules d
   WHERE d.is_active
     AND d.trigger_class IN ('CONTEXT_SCHEDULE', 'CONTEXT_BLOCK')
),
w AS (
  SELECT lower(s.crop_code) AS crop_code, s.cultivation_method, s.crop_cycle,
         lower(s.growth_stage) AS stage, s.das_min, s.das_max,
         lower(coalesce(s.das_reference, 'sowing')) AS das_reference
    FROM public.crop_stage_master s
   WHERE s.is_active
     AND s.cultivation_method IS NOT NULL
     AND coalesce(s.stage_node_type, '') NOT IN ('alias', 'operational')
),
land_type AS (
  -- one row per kind of land: crop + method + cycle; a crop/method whose rows are all
  -- 'universal' (no plant/ratoon split) is one kind of land with cycle 'universal'
  SELECT DISTINCT crop_code, cultivation_method, crop_cycle FROM w WHERE crop_cycle <> 'universal'
  UNION
  SELECT DISTINCT w1.crop_code, w1.cultivation_method, 'universal' FROM w w1
   WHERE NOT EXISTS (SELECT 1 FROM w w2 WHERE w2.crop_code = w1.crop_code
                       AND w2.cultivation_method = w1.cultivation_method AND w2.crop_cycle <> 'universal')
),
pairs AS (
  SELECT r.*, lt.cultivation_method AS land_method, lt.crop_cycle AS land_cycle,
         (r.stages && ARRAY['universal', 'all', 'any', '*']) AS is_universal,
         (r.crop_age_days_min IS NOT NULL OR r.crop_age_days_max IS NOT NULL) AS has_days
    FROM r
    JOIN land_type lt ON lt.crop_code = r.crop_code
   WHERE cardinality(r.stages) > 0
     AND (cardinality(r.methods) = 0
          OR r.methods && ARRAY['universal', 'all', 'any', '*']
          OR lt.cultivation_method = ANY (r.methods))
),
calc AS (
  SELECT p.*,
         (SELECT string_agg(w.stage || ' ' || w.das_min || '-' || w.das_max, ', ' ORDER BY w.das_min)
            FROM w
           WHERE w.crop_code = p.crop_code AND w.cultivation_method = p.land_method
             AND w.crop_cycle IN (p.land_cycle, 'universal') AND w.stage = ANY (p.stages)) AS stage_windows,
         (SELECT string_agg(DISTINCT w.das_reference, ', ')
            FROM w
           WHERE w.crop_code = p.crop_code AND w.cultivation_method = p.land_method
             AND w.crop_cycle IN (p.land_cycle, 'universal') AND w.stage = ANY (p.stages)) AS stage_clocks,
         CASE WHEN p.has_days THEN
           (SELECT count(*)
              FROM generate_series(coalesce(p.crop_age_days_min, 0),
                                   least(coalesce(p.crop_age_days_max, coalesce(p.crop_age_days_min, 0) + 500),
                                         coalesce(p.crop_age_days_min, 0) + 500)) g(d)
             WHERE p.is_universal
                OR EXISTS (SELECT 1 FROM w
                            WHERE w.crop_code = p.crop_code AND w.cultivation_method = p.land_method
                              AND w.crop_cycle IN (p.land_cycle, 'universal')
                              AND w.stage = ANY (p.stages)
                              AND g.d BETWEEN w.das_min AND w.das_max))
         END AS live_days,
         CASE WHEN p.has_days THEN
           least(coalesce(p.crop_age_days_max, coalesce(p.crop_age_days_min, 0) + 500),
                 coalesce(p.crop_age_days_min, 0) + 500) - coalesce(p.crop_age_days_min, 0) + 1
         END AS rule_days
    FROM pairs p
)
SELECT c.crop_code,
       c.rule_id,
       c.trigger_class,
       c.stages AS stage_applicable,
       c.crop_age_days_min,
       c.crop_age_days_max,
       c.region_code,
       c.land_method AS land_cultivation_method,
       c.land_cycle AS land_crop_cycle,
       c.stage_windows,
       c.stage_clocks,
       c.live_days,
       c.rule_days,
       CASE WHEN NOT c.is_universal AND c.stage_windows IS NULL THEN 'stage_never_returned'
            WHEN c.stage_clocks ~ '(transplanting|ratoon_initiation|nursery_sowing|hardening_start)'
              THEN 'day_range_clock_differs'
            ELSE 'day_range_outside_stage' END AS issue
  FROM calc c
 WHERE (NOT c.is_universal AND c.stage_windows IS NULL)
    OR (c.has_days AND c.live_days < c.rule_days);

COMMENT ON VIEW public.v_context_rule_window_gaps IS
  'Read-only check: active CONTEXT_SCHEDULE / CONTEXT_BLOCK rules that the chat advisory lane cannot serve (stage never returned for that land type) or can serve only on some of their own days (day range outside the stage window). Same matching as decision/context-rule-selector.ts.';
