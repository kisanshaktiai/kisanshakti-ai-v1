-- ═══════════════════════════════════════════════════════════════════════════
-- PRECHECK for 20261208111619_proactive_rule_temperature_range_fix.sql - READ-ONLY, run by hand
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Every row should show ok = true before the migration is applied. Step 1 was applied 2026-12-08 (version 20261208111619):
-- from then on the first four rows show ok = false with detail 'already applied' - that is expected.
-- ═══════════════════════════════════════════════════════════════════════════

with bad as (  -- rules whose AND-list has a lower bound above its upper bound on the same value
  SELECT p.rule_code
    FROM public.proactive_rules p
   WHERE EXISTS (
     SELECT 1
       FROM (SELECT e->>'path' AS path, e->>'op' AS op,
                    CASE WHEN jsonb_typeof(e->'value') = 'number' THEN (e->>'value')::numeric END AS v
               FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.conditions->'all') = 'array' THEN p.conditions->'all' ELSE '[]'::jsonb END) e) lo,
            (SELECT e->>'path' AS path, e->>'op' AS op,
                    CASE WHEN jsonb_typeof(e->'value') = 'number' THEN (e->>'value')::numeric END AS v
               FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.conditions->'all') = 'array' THEN p.conditions->'all' ELSE '[]'::jsonb END) e) hi
      WHERE lo.path = hi.path
        AND lo.op IN ('gt', 'gte') AND hi.op IN ('lt', 'lte')
        AND (lo.v > hi.v OR (lo.v = hi.v AND (lo.op = 'gt' OR hi.op = 'lt'))))
)
select 'audited state: ' || x.code as check_name,
       coalesce(p.is_active
         and p.conditions->'metadata'->>'compiler' = 'sql-2.0'
         and case when jsonb_typeof(p.conditions->'legacy_source'->'temp_min') = 'number'
                   and jsonb_typeof(p.conditions->'legacy_source'->'temp_max') = 'number'
                  then (p.conditions->'legacy_source'->>'temp_min')::numeric < (p.conditions->'legacy_source'->>'temp_max')::numeric
                  else false end
         and p.conditions->'all' @> jsonb_build_array(
               jsonb_build_object('op', 'gt', 'path', 'weather.temp', 'value', p.conditions->'legacy_source'->'temp_max'),
               jsonb_build_object('op', 'lt', 'path', 'weather.temp', 'value', p.conditions->'legacy_source'->'temp_min'))
         and (select count(*) from jsonb_array_elements(p.conditions->'all') e where e->>'path' = 'weather.temp') = 2,
         false) as ok,
       coalesce(case when p.conditions->'metadata'->>'compiler' = 'manual-2026-12-08' then 'already applied' end,
                (select string_agg((e->>'path') || ' ' || (e->>'op') || ' ' || (e->>'value'), '; ' order by a.ord)
                   from jsonb_array_elements(p.conditions->'all') with ordinality as a(e, ord)),
                'rule not found') as detail
  from unnest(ARRAY['POTATO_PR_BLACK_SCURF', 'POTATO_PR_EB_RISK', 'WHEAT_PROACTIVE_BROWN_RUST_001', 'WHEAT_PROACTIVE_YELLOW_RUST_001']) as x(code)
  left join public.proactive_rules p on p.rule_code = x.code
union all
select 'no other rule has a lower bound above its upper bound on the same value',
       not exists (select 1 from bad where bad.rule_code <> all (ARRAY['POTATO_PR_BLACK_SCURF', 'POTATO_PR_EB_RISK', 'WHEAT_PROACTIVE_BROWN_RUST_001', 'WHEAT_PROACTIVE_YELLOW_RUST_001'])),
       (select string_agg(bad.rule_code, ', ' order by bad.rule_code) from bad)
union all
select 'other band rules write a band as gte low and lte high',
       count(*) > 0, count(*) || ' rules'
  from public.proactive_rules p
 where p.conditions->'all' @> '[{"op": "gte", "path": "weather.temp"}]'::jsonb
   and p.conditions->'all' @> '[{"op": "lte", "path": "weather.temp"}]'::jsonb
union all
select 'no alert has ever been raised by the four rules',
       not exists (select 1 from public.proactive_alerts a where a.rule_id = any (ARRAY['POTATO_PR_BLACK_SCURF', 'POTATO_PR_EB_RISK', 'WHEAT_PROACTIVE_BROWN_RUST_001', 'WHEAT_PROACTIVE_YELLOW_RUST_001'])),
       (select count(*)::text from public.proactive_alerts a where a.rule_id = any (ARRAY['POTATO_PR_BLACK_SCURF', 'POTATO_PR_EB_RISK', 'WHEAT_PROACTIVE_BROWN_RUST_001', 'WHEAT_PROACTIVE_YELLOW_RUST_001'])) || ' alerts'
union all
select 'no trigger on proactive_rules other than trg_norm_crop_code (fires on crop_code only)',
       not exists (select 1 from pg_trigger t where t.tgrelid = 'public.proactive_rules'::regclass
                    and not t.tgisinternal and t.tgname <> 'trg_norm_crop_code'),
       (select string_agg(t.tgname, ', ') from pg_trigger t where t.tgrelid = 'public.proactive_rules'::regclass and not t.tgisinternal);
