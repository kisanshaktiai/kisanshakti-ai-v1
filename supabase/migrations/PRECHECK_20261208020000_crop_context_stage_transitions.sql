-- ═══════════════════════════════════════════════════════════════════════════
-- PRECHECK for STAGED_20261208020000_crop_context_stage_transitions.sql — READ-ONLY, run by hand
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Every row should show ok = true before the migration is applied. A 'DRIFTED — stop' detail means a
-- function changed since 2026-12-08: do not apply; the migration must be rebuilt from the new live body.
-- ═══════════════════════════════════════════════════════════════════════════

select 'base unchanged: public.evaluate_stage_transitions(uuid,uuid)' as check_name,
       md5(prosrc) in ('469d4234edfbc854397f754753e2c267', '6f0f9747df7772a1237b763d1b1da5a5') as ok,
       case md5(prosrc) when '469d4234edfbc854397f754753e2c267' then 'base' when '6f0f9747df7772a1237b763d1b1da5a5' then 'already step 1b' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.evaluate_stage_transitions(uuid,uuid)'::regprocedure
union all
select 'base unchanged: public.evaluate_stage_validation(uuid,text)' as check_name,
       md5(prosrc) in ('6a43533a80c8aa09330e924cb7a7fe25', '9fa682c72c88294bf16c4adb5b319cc5') as ok,
       case md5(prosrc) when '6a43533a80c8aa09330e924cb7a7fe25' then 'base' when '9fa682c72c88294bf16c4adb5b319cc5' then 'already step 1b' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.evaluate_stage_validation(uuid,text)'::regprocedure
union all
select 'base unchanged: public.initialize_crop_cycle_stage(uuid)' as check_name,
       md5(prosrc) in ('9f3ef38b4907976c32ef6c387229cd81', '1ef29337fd3ed38abb243aa80ed0ea00') as ok,
       case md5(prosrc) when '9f3ef38b4907976c32ef6c387229cd81' then 'base' when '1ef29337fd3ed38abb243aa80ed0ea00' then 'already step 1b' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.initialize_crop_cycle_stage(uuid)'::regprocedure
union all
select 'base unchanged: public.apply_stage_transitions(uuid)' as check_name,
       md5(prosrc) in ('de389e0fd9f5ae6c53c89cdd9ad87087', 'd68f52fab0a03beafb6b8635bf1c361f') as ok,
       case md5(prosrc) when 'de389e0fd9f5ae6c53c89cdd9ad87087' then 'base' when 'd68f52fab0a03beafb6b8635bf1c361f' then 'already step 1b' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.apply_stage_transitions(uuid)'::regprocedure
union all
select 'step 1a in place: resolve_crop_context(uuid)',
       coalesce((select md5(prosrc) from pg_proc where oid = to_regprocedure('public.resolve_crop_context(uuid)')) = 'de4a1d8a4597e963c5d31c590467bad5', false),
       coalesce((select md5(prosrc) from pg_proc where oid = to_regprocedure('public.resolve_crop_context(uuid)')), 'absent');
