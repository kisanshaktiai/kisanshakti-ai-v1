-- ═══════════════════════════════════════════════════════════════════════════
-- PRECHECK for STAGED_20261208130000_crop_stage_band_source_link.sql — READ-ONLY, run by hand
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Every row should show ok = true before the migration is applied.
-- ═══════════════════════════════════════════════════════════════════════════

select 'column not there yet (or already step 3)' as check_name,
       coalesce((select data_type = 'uuid' from information_schema.columns
                  where table_schema = 'public' and table_name = 'crop_stage_master' and column_name = 'ndvi_band_source_id'), true) as ok,
       coalesce((select 'already present: ' || data_type from information_schema.columns
                  where table_schema = 'public' and table_name = 'crop_stage_master' and column_name = 'ndvi_band_source_id'), 'absent') as detail
union all
select 'knowledge_sources.id is the primary key',
       exists (select 1 from pg_constraint where conrelid = 'public.knowledge_sources'::regclass and contype = 'p'
                 and conkey = array[(select attnum from pg_attribute where attrelid = 'public.knowledge_sources'::regclass and attname = 'id')]),
       null
union all
select 'no function uses the crop_stage_master row type or inserts into it without a column list',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname not in ('pg_catalog', 'information_schema') and p.prokind in ('f', 'p')
                      and (p.prosrc ~* 'crop_stage_master%rowtype'
                           or p.prosrc ~* 'insert\s+into\s+(public\.)?crop_stage_master\s*(values|select)'
                           or pg_get_function_result(p.oid) ilike '%crop_stage_master%')),
       null
union all
select 'no column or table is typed with the crop_stage_master row type',
       not exists (select 1 from pg_attribute a where a.atttypid = (select reltype from pg_class where oid = 'public.crop_stage_master'::regclass))
       and not exists (select 1 from pg_class t where t.reloftype = (select reltype from pg_class where oid = 'public.crop_stage_master'::regclass)),
       null
union all
select 'RLS on crop_stage_master with only a read policy',
       (select relrowsecurity from pg_class where oid = 'public.crop_stage_master'::regclass)
       and not exists (select 1 from pg_policy where polrelid = 'public.crop_stage_master'::regclass and polcmd <> 'r'),
       null;
