-- ═══════════════════════════════════════════════════════════════════════════
-- PRECHECK for STAGED_20261208010000_crop_context_authority.sql (migration 20261208010000_crop_context_authority) — READ-ONLY, run by hand
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Every row should show ok = true before the migration is applied. A 'DRIFTED — stop' detail means a
-- function changed since 2026-12-08: do not apply; the migration must be rebuilt from the new live body.
-- ═══════════════════════════════════════════════════════════════════════════

select 'base unchanged: public.resolve_biological_profile(uuid,date)' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('6d7adb9c4685321c743c7fe55aac1166', 'f8919e331f0b9d707067e4070b3d1b92') as ok,
       case md5(replace(prosrc, E'\r', '')) when '6d7adb9c4685321c743c7fe55aac1166' then 'base' when 'f8919e331f0b9d707067e4070b3d1b92' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.resolve_biological_profile(uuid,date)'::regprocedure
union all
select 'base unchanged: public.resolve_crop_phenology(uuid)' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('a6fd6d4bf72dedf34f102b6ba4c30c33', '6ef892e4ee2121014463efdeba694d86') as ok,
       case md5(replace(prosrc, E'\r', '')) when 'a6fd6d4bf72dedf34f102b6ba4c30c33' then 'base' when '6ef892e4ee2121014463efdeba694d86' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.resolve_crop_phenology(uuid)'::regprocedure
union all
select 'base unchanged: public.resolve_germination_anchor(uuid)' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('a0161dd1b3cb9b83c289411e47fcc930', '041fd7f85fd7eda29d4e6cd3ca766342') as ok,
       case md5(replace(prosrc, E'\r', '')) when 'a0161dd1b3cb9b83c289411e47fcc930' then 'base' when '041fd7f85fd7eda29d4e6cd3ca766342' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.resolve_germination_anchor(uuid)'::regprocedure
union all
select 'base unchanged: public.check_germination_gate(uuid)' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('e0448196b3efd3fc40a2ba40935ef1c7', '385dd2e488e3373363766345fe07f677') as ok,
       case md5(replace(prosrc, E'\r', '')) when 'e0448196b3efd3fc40a2ba40935ef1c7' then 'base' when '385dd2e488e3373363766345fe07f677' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.check_germination_gate(uuid)'::regprocedure
union all
select 'base unchanged: public.build_land_farm_state(uuid,date)' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('5bbb66dbfaf7f5539fede792bf9c9a49', 'ef9fbfbed833977b4a992bdb97f14c37') as ok,
       case md5(replace(prosrc, E'\r', '')) when '5bbb66dbfaf7f5539fede792bf9c9a49' then 'base' when 'ef9fbfbed833977b4a992bdb97f14c37' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.build_land_farm_state(uuid,date)'::regprocedure
union all
select 'base unchanged: public.run_daily_farm_state(date)' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('3259c324c9ed5d2943f4a98b60867290', '04726fbaf7bdd6273a4060161e4e61d6') as ok,
       case md5(replace(prosrc, E'\r', '')) when '3259c324c9ed5d2943f4a98b60867290' then 'base' when '04726fbaf7bdd6273a4060161e4e61d6' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.run_daily_farm_state(date)'::regprocedure
union all
select 'base unchanged: public.run_daily_farm_decisions(date)' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('2328ef01ba874855bd6d9179a4405b78', '8fb495ea619f8564a0a671e18711335f') as ok,
       case md5(replace(prosrc, E'\r', '')) when '2328ef01ba874855bd6d9179a4405b78' then 'base' when '8fb495ea619f8564a0a671e18711335f' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.run_daily_farm_decisions(date)'::regprocedure
union all
select 'base unchanged: public.run_daily_phenology()' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('d60bf8a3fd4803abbe5af1e4deb08d3a', '4d34fd0b87462d53c9c7e20c119f9f39') as ok,
       case md5(replace(prosrc, E'\r', '')) when 'd60bf8a3fd4803abbe5af1e4deb08d3a' then 'base' when '4d34fd0b87462d53c9c7e20c119f9f39' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.run_daily_phenology()'::regprocedure
union all
select 'base unchanged: public.record_transplant(uuid,date)' as check_name,
       md5(replace(prosrc, E'\r', '')) in ('eee546a21ec752cb80901c5404bda224', 'f7a3fa9afa80185cf8a71ebf1678b4eb') as ok,
       case md5(replace(prosrc, E'\r', '')) when 'eee546a21ec752cb80901c5404bda224' then 'base' when 'f7a3fa9afa80185cf8a71ebf1678b4eb' then 'already step 1a' else 'DRIFTED — stop' end as detail
  from pg_proc where oid = 'public.record_transplant(uuid,date)'::regprocedure
union all
select 'gate function present: land_has_active_crop_cycle(uuid)',
       to_regprocedure('public.land_has_active_crop_cycle(uuid)') is not null, null
union all
select 'new function absent or already step 1a: resolve_crop_context(uuid)',
       to_regprocedure('public.resolve_crop_context(uuid)') is null
       or (select md5(prosrc) from pg_proc where oid = to_regprocedure('public.resolve_crop_context(uuid)')) = 'de4a1d8a4597e963c5d31c590467bad5',
       coalesce((select md5(prosrc) from pg_proc where oid = to_regprocedure('public.resolve_crop_context(uuid)')), 'absent')
union all
select 'no land has two active schedules with a sowing date',
       not exists (select 1 from public.crop_schedules cs where cs.is_active and cs.sowing_date is not null
                    group by cs.land_id having count(*) > 1), null
union all
select 'every active schedule on a land with an active crop cycle has crop_id',
       not exists (select 1 from public.crop_schedules cs
                    where cs.is_active and cs.sowing_date is not null and cs.crop_id is null
                      and public.land_has_active_crop_cycle(cs.land_id)), null
union all
select 'every active crop + method of those schedules has exactly one non-transplanting das_reference',
       not exists (
         select 1
           from public.crop_schedules cs
           join public.crops c on c.id = cs.crop_id
          where cs.is_active and cs.sowing_date is not null and public.land_has_active_crop_cycle(cs.land_id)
            and (select count(distinct lower(m.das_reference)) from public.crop_stage_master m
                  where lower(m.crop_code) = lower(c.value)
                    and lower(m.cultivation_method) = lower(cs.cultivation_method)
                    and m.is_active and m.das_reference is not null
                    and lower(m.das_reference) <> 'transplanting') <> 1),
       'informational: false only means resolve_germination_anchor returns anchor_type null for that land';
