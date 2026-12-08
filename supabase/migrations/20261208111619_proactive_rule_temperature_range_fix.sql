-- 2026-12-08 - Proactive alert engine, step 1: four disease rules get back the temperature band of their own
--   source values. 1 stays active (POTATO_PR_EB_RISK); 3 are held until their evidence is complete.
-- STATUS: APPLIED 2026-12-08 16:46 IST on owner approval, as migration version 20261208111619 (the statement md5
--   stored in the migration history equals the one below). It was checked first with PRECHECK_20261208111619_proactive_rule_temperature_range_fix.sql
--   (8 of 8 rows ok = true) and DRYRUN_20261208111619_proactive_rule_temperature_range_fix.sql (ends with RAISE EXCEPTION 'DRYRUN ...', so
--   nothing is kept). Undo: ROLLBACK_20261208111619_proactive_rule_temperature_range_fix.sql.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app) - shared Supabase project qfklkkzxemsbeniyugiz.
--
-- Rule: a rule's temperature condition says what the rule's own source values say. These four rows keep their source
--   values in conditions.legacy_source; temp_min and temp_max are the band that favours the disease (each row is
--   alert_category disease_risk and its message names that band). The other 11 band rules in proactive_rules write a
--   band as weather.temp gte <low> AND weather.temp lte <high>; the three rice rules were rewritten that way by hand on
--   2026-09-13 (metadata.compiler 'manual-2026-09-13').
-- Before: the 2026-08-08 compile (metadata.compiler 'sql-2.0', migration 20260808192454) read temp_min and temp_max of
--   these condition_type 'weather' rows as warning limits and wrote weather.temp gt <high> AND weather.temp lt <low>.
--   No reading is above the high value and below the low value at once, so these four rules have never fired
--   (0 of the 4441 rows in proactive_alerts).
-- Now: weather.temp gte temp_min AND weather.temp lte temp_max, both read from the row's own legacy_source; the
--   statement types no number. Humidity and leaf-wetness predicates, stages, priority, cooldown, graph link and
--   messages are not touched. metadata.compiler becomes 'manual-2026-12-08'; the old compile (compiler, compiled_at,
--   all) is kept in metadata.previous_compile, and metadata.note says why.
-- Which rules may fire after this (decided on the published evidence below; c_hold in the statement - to change it,
--   edit that list here AND in the DRYRUN file):
--   stays active POTATO_PR_EB_RISK - its band and its 6 h leaf-wetness condition both match the published range
--   held         WHEAT_PROACTIVE_YELLOW_RUST_001, POTATO_PR_BLACK_SCURF, WHEAT_PROACTIVE_BROWN_RUST_001
--                - is_active false, reason in metadata.hold_reason. The engine loads only is_active rules, so a
--                held rule behaves as it does today: it never fires.
-- Not in this step (each needs the owner's source check): message wording, a region scope for yellow rust, a
--   leaf-wetness term for brown rust, the stage lists, black scurf as a pre-planting task.
-- Guard: the statement changes the four rows only while each is still active, compiled by sql-2.0, with exactly the
--   two impossible temperature predicates built from its legacy_source; otherwise it raises and changes nothing.
--   It refuses to run a second time for the same reason. Nothing is deleted.
-- Statement md5 (the DO block below, without the final semicolon): 8e0a3a5c42c6751215482a2b3cf9c956
--
-- Agronomic audit, 2026-12-08 (each point for the owner to check against the source before step 2):
--   POTATO_PR_EB_RISK  band 20-30 C with 6 h or more of leaf wetness agrees with the published early-blight range
--     (Alternaria solani: epidemics at 20-30 C; 3 h of leaf wetness at 21-25 C is enough for lesions - review in
--     PMC8451811; disease is low early in the season and fastest during tuber bulking - NDSU PP1892). Kept active.
--     Message says the spots are "imminent" (it is a risk, not a sighting) and the Hindi text misspells percent:
--     step 2. Maturation is not in the stage list although linked advice covers it: step 2.
--   WHEAT_PROACTIVE_BROWN_RUST_001  band 15-25 C agrees with published leaf-rust conditions (USDA-ARS Cereal Disease
--     Laboratory; UGA Extension C 1060); those sources tie infection to dew or free moisture, which this rule reads
--     only as humidity 65 % or more, while the database's own WHEAT_WEATHER_RUST_RISK_WINDOW_001 text says above
--     70 %. Leaf rust matters in every Indian wheat zone. Its stage list leaves out jointing and heading, which its
--     linked advice covers. Held: its moisture condition is weaker than the published one and no field record
--     exists to check it; step 2 adds a leaf-wetness condition (derived.lwd_est, already stored) from a verified
--     source, then activates it.
--   WHEAT_PROACTIVE_YELLOW_RUST_001  band 8-15 C is near the published stripe-rust optimum (FAO, Roelfs et al. 1992),
--     but the message speaks of a 3-day forecast while the engine reads the current reading; the rule has no region
--     scope although yellow rust is a disease of the northern hills and north-western plains zones; the database
--     also holds 10-22 C (WHEAT_WEATHER_RUST_RISK_WINDOW_001) and 10-20 C (WHEAT_DIAG_RUST_DIFFERENTIAL_001). Held.
--   POTATO_PR_BLACK_SCURF  seed- and soil-borne: infected seed tubers are the main source (Potato Journal, ICAR); the
--     published control is seed treatment before planting, clean seed and rotation. This rule fires after planting
--     on air temperature and air humidity, and no advice is linked at its vegetative stage. Held; step 2 proposal
--     is a pre-planting task instead of a weather alert.
--
-- Read-only replay before writing this file (same predicates; weather_observations of the nearest cell within
--   55 km; the engine's hours 05-21 UTC; leaf wetness from land_weather_state, kept from 2026-08 only):
--   Last 90 days, 637 land-days on active lands, weather part only (no crop or stage gate): black scurf 300 days
--     (47.1 %), early blight 15 (2.4 %), brown rust 332 (52.1 %), yellow rust 0. By month brown rust was
--     Sep 100 %, Oct 57 %, Nov 22 %, Dec 16 % - outside the wheat stages it is gated to.
--   With the crop and stage gate: 0 alerts in those 90 days (no potato land; the one wheat land was at day 0-8).
--   Last season, at the places of the wheat schedules entered in the system then (test entries - no field record
--     exists, so this shows only how often the weather matched, not whether an alert would have been right;
--     temperature and humidity only, no leaf wetness stored then):
--     brown rust  Khari schedule (sown 2025-11-30) 2 of 26 observed gate days (Feb 18, Feb 19);
--                 Vadd farm schedule (sown 2025-12-26) 6 of 35 (Apr 9, 19, 26, 27, 30, May 1);
--     yellow rust 0 of 33 and 0 of 32.
--   The only wheat schedule now is the Kodoli Mala test entry (sown 2026-11-30; the field carries sugarcane).
--
-- What this can change (check these after apply):
--   Farmer app (living-farm-ui): Home AlertsSummaryCard, FieldHome, the alerts list (useProactiveAlerts), the offline
--     copy (localDB, syncService) and alerts the AI chat reads (EnhancedAIChatInterface) - an early-blight alert
--     on a potato land in vegetative, tuber initiation or tuber bulking. No potato land exists today, so nothing
--     changes until one is added.
--   Database: derive_farm_decisions and build_land_farm_state read proactive_alerts, so such an alert can add a watch
--     item to the land's farm decisions.
--   Tenant Portal (local-update-1208): AlertsPage (useTenantProactiveAlerts).
--   Admin panel: governance-audit counts every proactive_rules row - the count does not change.
--   The two held rules: nothing visible changes (they have never fired).
--
-- Dry run on live data (DRYRUN_20261208111619_proactive_rule_temperature_range_fix.sql, rolled back):
--   Run 2026-12-08 15:20 IST on the shared project, after the PRECHECK passed again (8 of 8 rows ok = true); it ended
--   with RAISE EXCEPTION, so nothing was kept. The message, as returned:
--   DRYRUN step 1, rolled back. statement md5 8e0a3a5c42c6751215482a2b3cf9c956, rollback md5 5520311d3bbb6149cd8cdb653fd114dc
--   rules the engine loads (is_active, env-intelligence): 39 -> 36
--   rules with an impossible bound pair: POTATO_PR_BLACK_SCURF, POTATO_PR_EB_RISK, WHEAT_PROACTIVE_BROWN_RUST_001, WHEAT_PROACTIVE_YELLOW_RUST_001  ->  none
--   proactive_rules rows changed: 4
--   POTATO_PR_BLACK_SCURF: active true -> false; temperature gt 25 and lt 15 -> lte 25 and gte 15; band = legacy_source true;
--     other predicates unchanged true; graph, engine, legacy_source unchanged true; old compile kept true;
--     compiler manual-2026-12-08; hold reason set; active lands whose crop and stage open it today 0
--   POTATO_PR_EB_RISK: active true -> true; temperature gt 30 and lt 20 -> lte 30 and gte 20; band = legacy_source true;
--     other predicates unchanged true; graph, engine, legacy_source unchanged true; old compile kept true;
--     compiler manual-2026-12-08; hold reason none; active lands whose crop and stage open it today 0
--   WHEAT_PROACTIVE_BROWN_RUST_001: active true -> false; temperature gt 25 and lt 15 -> lte 25 and gte 15; band = legacy_source true;
--     other predicates unchanged true; graph, engine, legacy_source unchanged true; old compile kept true;
--     compiler manual-2026-12-08; hold reason set; active lands whose crop and stage open it today 0
--   WHEAT_PROACTIVE_YELLOW_RUST_001: active true -> false; temperature gt 15 and lt 8 -> lte 15 and gte 8; band = legacy_source true;
--     other predicates unchanged true; graph, engine, legacy_source unchanged true; old compile kept true;
--     compiler manual-2026-12-08; hold reason set; active lands whose crop and stage open it today 0
--   second run: refused: expected 4 rules in the audited state, found 0 - nothing changed
--   ROLLBACK restores the rows: yes - conditions and is_active equal the snapshot

DO $mig$
DECLARE
  c_rules constant text[] := ARRAY['POTATO_PR_BLACK_SCURF', 'POTATO_PR_EB_RISK', 'WHEAT_PROACTIVE_BROWN_RUST_001', 'WHEAT_PROACTIVE_YELLOW_RUST_001'];
  -- Rules kept from firing (is_active false) until their source data is verified. Edit only this list.
  c_hold constant jsonb := jsonb_build_object(
    'WHEAT_PROACTIVE_YELLOW_RUST_001', 'held 2026-12-08 until its source data is verified: the message speaks of a forecast but the engine reads the current weather; no region scope; three different temperature bands for this disease exist in the database',
    'POTATO_PR_BLACK_SCURF', 'held 2026-12-08 until its source data is verified: a seed- and soil-borne disease managed before planting; this rule fires after planting on air temperature and humidity; no advice is linked at its vegetative stage',
    'WHEAT_PROACTIVE_BROWN_RUST_001', 'held 2026-12-08 until a leaf-wetness condition from a verified published source is added: published sources tie infection to dew or free moisture but this rule reads only air humidity; no field record exists to check it');
  c_note constant text := 'temperature band restored from legacy_source: weather.temp gte temp_min and lte temp_max (the sql-2.0 compile, gt temp_max and lt temp_min, could never be true)';
  n int;
BEGIN
  UPDATE public.proactive_rules r
     SET conditions = jsonb_set(
           jsonb_set(r.conditions, '{all}',
             (SELECT jsonb_agg(CASE
                       WHEN e->>'path' = 'weather.temp' AND e->>'op' = 'gt' AND e->'value' = r.conditions->'legacy_source'->'temp_max'
                         THEN jsonb_set(e, '{op}', '"lte"')
                       WHEN e->>'path' = 'weather.temp' AND e->>'op' = 'lt' AND e->'value' = r.conditions->'legacy_source'->'temp_min'
                         THEN jsonb_set(e, '{op}', '"gte"')
                       ELSE e END ORDER BY a.ord)
                FROM jsonb_array_elements(r.conditions->'all') WITH ORDINALITY AS a(e, ord))),
           '{metadata}',
           ((r.conditions->'metadata') - 'compiled_at')
             || jsonb_build_object(
                  'compiler', 'manual-2026-12-08',
                  'note', c_note,
                  'previous_compile', jsonb_build_object(
                    'compiler', r.conditions->'metadata'->'compiler',
                    'compiled_at', r.conditions->'metadata'->'compiled_at',
                    'all', r.conditions->'all'))
             || CASE WHEN (c_hold->>r.rule_code) IS NOT NULL
                     THEN jsonb_build_object('hold_reason', c_hold->r.rule_code)
                     ELSE '{}'::jsonb END),
         is_active = (c_hold->>r.rule_code) IS NULL,
         updated_at = now()
   WHERE r.rule_code = ANY (c_rules)
     AND r.is_active
     AND r.conditions->'metadata'->>'compiler' = 'sql-2.0'
     AND CASE WHEN jsonb_typeof(r.conditions->'legacy_source'->'temp_min') = 'number'
               AND jsonb_typeof(r.conditions->'legacy_source'->'temp_max') = 'number'
              THEN (r.conditions->'legacy_source'->>'temp_min')::numeric < (r.conditions->'legacy_source'->>'temp_max')::numeric
              ELSE false END
     AND r.conditions->'all' @> jsonb_build_array(
           jsonb_build_object('op', 'gt', 'path', 'weather.temp', 'value', r.conditions->'legacy_source'->'temp_max'),
           jsonb_build_object('op', 'lt', 'path', 'weather.temp', 'value', r.conditions->'legacy_source'->'temp_min'))
     AND (SELECT count(*) FROM jsonb_array_elements(r.conditions->'all') e WHERE e->>'path' = 'weather.temp') = 2;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN
    RAISE EXCEPTION 'expected 4 rules in the audited state, found % - nothing changed', n;
  END IF;
END
$mig$;
