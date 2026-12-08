-- ═══════════════════════════════════════════════════════════════════════════
-- PRECHECK for STAGED_20261208120000_crop_context_stage_cache_and_soft_cancel.sql — READ-ONLY, run by hand
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Every row should show ok = true before the migration is applied.
-- ═══════════════════════════════════════════════════════════════════════════

select 'base unchanged: public.sync_land_stage_cache()' as check_name,
       md5(prosrc) in ('ae7c159bd4606248d2ae48548ba048b1', 'f4c55992b1d972b258b5153401656f29') as ok,
       case md5(prosrc) when 'ae7c159bd4606248d2ae48548ba048b1' then 'base' when 'f4c55992b1d972b258b5153401656f29' then 'already step 1c' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.sync_land_stage_cache()'::regprocedure
union all
select 'base unchanged: public.record_transplant(uuid,date)' as check_name,
       md5(prosrc) in ('f7a3fa9afa80185cf8a71ebf1678b4eb', '563627c47791ce1c8845fb2591d97491') as ok,
       case md5(prosrc) when 'f7a3fa9afa80185cf8a71ebf1678b4eb' then 'base' when '563627c47791ce1c8845fb2591d97491' then 'already step 1c' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.record_transplant(uuid,date)'::regprocedure
union all
select 'step 1a in place: resolve_crop_context(uuid)',
       coalesce((select md5(prosrc) from pg_proc where oid = to_regprocedure('public.resolve_crop_context(uuid)')) = 'de4a1d8a4597e963c5d31c590467bad5', false),
       null
union all
select 'the four schedules: still active (or already soft-cancelled), all on deleted lands',
       (select count(*) from public.crop_schedules cs join public.lands l on l.id = cs.land_id
         where cs.id in ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5') and (l.is_active = false or l.deleted_at is not null)) = 4,
       (select string_agg(cs.id::text || '=' || cs.is_active::text, ' ' order by cs.id) from public.crop_schedules cs where cs.id in ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5'))
union all
select 'no other land_crops row would be touched than NewLand''s',
       not exists (select 1 from public.land_crops lc where lc.is_active and lc.land_id in ('3fe4bcbe-a357-4c34-bbe0-fb9991a31605', '45db3779-c365-44f3-87b5-41279a9aeba6', 'f81e5e24-e3d6-4e83-ab8e-8f2dd8e4752c', '156a9236-f822-444a-a45d-6fcf90c294b7') and lc.id <> '915ba9c1-bee9-444e-8caf-ae91e5005237'),
       null;
