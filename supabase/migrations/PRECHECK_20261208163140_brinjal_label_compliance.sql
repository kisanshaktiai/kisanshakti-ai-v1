-- PRECHECK for 20261208163140_brinjal_label_compliance.sql - READ-ONLY. REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app).
-- APPLIED 2026-12-08 22:01 IST as migration version 20261208163140. Before the apply all 39 rows read ok = true; after it they
-- read false by design (the rows changed).
-- Every row should show ok = true before the migration is applied.
select 'hold, audited state: ' || x.rule_id as check_name,
       coalesce(d.is_active and d.expert_approved is true and lower(d.crop_code) = 'brinjal' and d.active_ingredient = x.ai
                and d.is_farmer_servable = x.served, false) as ok,
       coalesce(d.active_ingredient || ' / servable ' || d.is_farmer_servable || ' / ' || d.phi_status, 'rule not found') as detail
  from (values ('BRINJAL_PEST_JASSID_IMID_001', 'Imidacloprid 17.8% SL', true), ('BRINJAL_DIS_LITTLE_LEAF_001', 'Imidacloprid 17.8% SL', true), ('BRINJAL_DIS_LEAFCURL_BUPRO_001', 'Buprofezin 25% SC', true), ('BRINJAL_PEST_THRIPS_FIP_001', 'Spinosad 45% SC / Fipronil 5% SC', true), ('BRINJAL_PEST_APHID_THIA_001', 'Thiamethoxam 25% WG', true), ('BRINJAL_DIS_MOSAIC_001', 'Thiamethoxam 25% WG', true), ('BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'Hexaconazole 5% EC', true), ('BRINJAL_DIS_ALT_MANCOZEB_001', 'Mancozeb 75% WP', true), ('BRINJAL_DIS_CERCO_MANCOZEB_001', 'Mancozeb 75% WP', true), ('BRINJAL_PEST_LACEWING_NEEM_001', 'Azadirachtin 1500 ppm', true), ('BRINJAL_DIS_PHOMOPSIS_SEED_001', 'Carboxin 37.5% + Thiram 37.5% WP', true), ('BRINJAL_WEED_PRE_EM_PENDI_001', 'Pendimethalin 30% EC', true), ('BRINJAL_DIS_PM_SULPHUR_001', 'Sulphur 80% WP', false)) as x(rule_id, ai, served)
  left join public.decision_rules d on d.rule_id = x.rule_id
union all
select 'verify, audited state: BRINJAL_PEST_BFSB_SPINOSAD_001',
       coalesce((select d.is_active and d.is_farmer_servable and d.active_ingredient = 'Spinosad 45% SC' and d.dosage_per_acre = '60 ml'
                        and d.phi_days = 3 and d.phi_status = 'PHI_REQUIRED_UNVERIFIED' and d.phi_source is null
                   from public.decision_rules d where d.rule_id = 'BRINJAL_PEST_BFSB_SPINOSAD_001'), false),
       null
union all
select 'text, audited state: ' || x.rule_id || '.' || x.field,
       coalesce(d.is_active and d.is_farmer_servable and lower(d.crop_code) = 'brinjal'
                and md5(case x.field when 'action_text' then d.action_text when 'cause' then d.cause else d.organic_alternative end) = x.m, false),
       null
  from (values ('BRINJAL_PEST_BFSB_SPINOSAD_001', 'action_text', '2f8a1ddfc0836e542902893e7e5975f1'), ('BRINJAL_PEST_WHITEFLY_DIAF_001', 'action_text', '6f124f3191587fbf8d71752539e96c26'), ('BRINJAL_DIS_DAMPING_OFF_001', 'action_text', 'ef984eec23299e090ec8d3ee54255ab6'), ('BRINJAL_DIS_DAMPING_OFF_001', 'cause', 'ec4305fb6d9c1a49a6c1bc74696602b8'), ('BRINJAL_PEST_MITE_SPIRO_001', 'organic_alternative', '827c7b36b40285b2872361240eb10002'), ('BRINJAL_DIAG_HOPPER_ID_001', 'action_text', '05161ea87560896e2ed18016433be820'), ('BRINJAL_DIAG_MITE_THRIPS_001', 'action_text', '58fea9d66836b49c8c9acde8386e7f43'), ('BRINJAL_GATE_FRAC_ROTATION', 'action_text', 'fa5c604ba9ef5372d5d73664f69c7b7f'), ('BRINJAL_GATE_IRAC_ROTATION', 'action_text', '59dba57ef42d7663d8c81582427cd580'), ('BRINJAL_GATE_MULTI_PEST', 'action_text', '86a67d34bf37f9c2630c07bd85b4f34a'), ('BRINJAL_GATE_MULTI_PEST', 'cause', '9ccac356e57bf59eca93a95801d14413'), ('BRINJAL_GATE_PHI_COMPLIANCE', 'action_text', '11fd6093cfd16102d7f254e5f135be1f'), ('BRINJAL_HARVEST_PHI_001', 'action_text', 'ad42fb9cec7c69934b74aed41c5e8399'), ('BRINJAL_MGT_NURSERY_PREP_001', 'action_text', '8caebc9aeae180079b6ec894dbd74959'), ('BRINJAL_MGT_SEED_TREATMENT_001', 'action_text', '041867bc4d554744ee71b67342f94869'), ('BRINJAL_MGT_SEED_TREATMENT_001', 'cause', '37e3b22819bd34790e3481bc4721c471'), ('BRINJAL_SAFETY_BANNED_CHEMS', 'action_text', '77f916eef28726252fa2e40c53daebce'), ('BRINJAL_SAFETY_BEE_001', 'action_text', '37d788a6024adf615a3f1d20e19bf913'), ('BRINJAL_SAFETY_REENTRY_001', 'action_text', '5ab2adae376f6d4830fa9b343e1641d3'), ('BRINJAL_SAFETY_TANK_MIX_001', 'action_text', '9be1953b5f5c239b560a0521381527bc'), ('BRINJAL_SAFETY_TANK_MIX_001', 'cause', '8a17148a6de3026ec178f54b48d0f45f'), ('BRINJAL_STR_HAIL_001', 'action_text', '2ae0ebe460211b52db3b507697c23065'), ('BRINJAL_STR_HAIL_001', 'organic_alternative', 'e2c6a24a5ff5f18c4e2820b405c7af8a')) as x(rule_id, field, m)
  left join public.decision_rules d on d.rule_id = x.rule_id
union all
select 'no batch QA row exists yet for these rules',
       not exists (select 1 from public.decision_rule_qa_findings f where f.rule_id = any (ARRAY['BRINJAL_DIAG_HOPPER_ID_001', 'BRINJAL_DIAG_MITE_THRIPS_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_DAMPING_OFF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_GATE_FRAC_ROTATION', 'BRINJAL_GATE_IRAC_ROTATION', 'BRINJAL_GATE_MULTI_PEST', 'BRINJAL_GATE_PHI_COMPLIANCE', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_MGT_NURSERY_PREP_001', 'BRINJAL_MGT_SEED_TREATMENT_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_PEST_BFSB_SPINOSAD_001', 'BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_PEST_MITE_SPIRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_WHITEFLY_DIAF_001', 'BRINJAL_SAFETY_BANNED_CHEMS', 'BRINJAL_SAFETY_BEE_001', 'BRINJAL_SAFETY_REENTRY_001', 'BRINJAL_SAFETY_TANK_MIX_001', 'BRINJAL_STR_HAIL_001', 'BRINJAL_WEED_PRE_EM_PENDI_001'])
                      and (f.finding_type in ('LABEL_CLAIM_ABSENT', 'LABEL_TEXT_CORRECTED') or f.resolution_note like 'set by brinjal label-compliance batch%')),
       null
union all
select 'decision_rule_qa_findings has the columns the batch writes',
       (select count(*) = 9 from information_schema.columns where table_schema = 'public' and table_name = 'decision_rule_qa_findings'
          and column_name in ('rule_id','finding_type','detail','detected_value','expected_value','status','resolved_by','resolution_note','resolved_at')),
       null;
