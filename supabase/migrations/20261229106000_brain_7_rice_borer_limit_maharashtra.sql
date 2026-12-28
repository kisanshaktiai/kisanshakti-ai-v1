-- DECISION BRAIN, FILE 7. Run after files 1 to 6 and before the ai-agriculture-chat deploy.
--
-- What: owner's decision of 29 December 2026. The spray limit for rice stem borer in Maharashtra is 5% dead hearts or 1 egg mass
-- per square metre (MPKV Rahuri, Krishi Darshani 2026, printed page 36). In all other states it stays 10% (etl_standards).
-- pest_limit_by_region holds the limit of a state; the two instructions no longer repeat a number that differs by state.
--
-- No DELETE, no DROP. Safe to run twice. Undo: set the row pest_limit_by_region to an empty object.
-- Answers affected: rice stem borer and leaf folder with a pesticide.

INSERT INTO public.system_config (config_key, config_value, description) VALUES
  ('pest_limit_by_region', '{"IN-MH": {"RICE_PEST_YSB_001": "5% dead hearts OR 1 egg mass/m²", "RICE_PEST_STEMBORER_LF_CTPR_SC_DRAFT_002": "5% dead hearts OR 10% folded leaves", "RICE_PEST_STEMBORER_LF_CTPR_GR_001": "5% dead hearts OR 1 egg mass/m²"}}'::jsonb, 'ai-agriculture-chat: treatment limit that a state recommends instead of the rule''s own limit. Region code, then rule_id. The words of each limit stand in threshold_unit_words.')
ON CONFLICT (config_key) DO NOTHING;

UPDATE public.system_config SET config_value = config_value || '{"5% dead hearts OR 1 egg mass/m²": {"mr": "100 पैकी 5 फुटव्यांत पोंगेमर किंवा एका चौरस मीटरमध्ये 1 अंडीपुंज", "hi": "100 में से 5 कल्लों में मृत गोभ या एक वर्ग मीटर में 1 अंडसमूह", "en": "dead heart in 5 of 100 tillers or 1 egg mass in one square metre"}, "5% dead hearts OR 10% folded leaves": {"mr": "100 पैकी 5 फुटव्यांत पोंगेमर किंवा 10 पाने गुंडाळलेली", "hi": "100 में से 5 कल्लों में मृत गोभ या 10 पत्तियाँ मुड़ी हुई", "en": "dead heart in 5 of 100 tillers or 10 of 100 leaves folded"}}'::jsonb, updated_at = now()
WHERE config_key = 'threshold_unit_words' AND NOT config_value @> '{"5% dead hearts OR 1 egg mass/m²": {"mr": "100 पैकी 5 फुटव्यांत पोंगेमर किंवा एका चौरस मीटरमध्ये 1 अंडीपुंज", "hi": "100 में से 5 कल्लों में मृत गोभ या एक वर्ग मीटर में 1 अंडसमूह", "en": "dead heart in 5 of 100 tillers or 1 egg mass in one square metre"}, "5% dead hearts OR 10% folded leaves": {"mr": "100 पैकी 5 फुटव्यांत पोंगेमर किंवा 10 पाने गुंडाळलेली", "hi": "100 में से 5 कल्लों में मृत गोभ या 10 पत्तियाँ मुड़ी हुई", "en": "dead heart in 5 of 100 tillers or 10 of 100 leaves folded"}}'::jsonb;

UPDATE public.decision_rules SET action_text = replace(action_text, 'IF YSB dead-heart ≥ 10% OR egg mass ≥ 1/m2: Apply', 'Only when the stem borer limit is reached: Apply')
WHERE rule_id = 'RICE_PEST_YSB_001' AND position('IF YSB dead-heart ≥ 10% OR egg mass ≥ 1/m2: Apply' IN action_text) > 0;

UPDATE public.decision_rules SET action_text = replace(action_text, 'If dead hearts exceed 10% or freshly folded leaves exceed 10% at the vegetative stage, spray', 'Only when the limit is reached at the vegetative stage, spray')
WHERE rule_id = 'RICE_PEST_STEMBORER_LF_CTPR_SC_DRAFT_002' AND position('If dead hearts exceed 10% or freshly folded leaves exceed 10% at the vegetative stage, spray' IN action_text) > 0;

INSERT INTO public.rule_source_evidence (rule_id, source_id, claim_supported, evidence_role, added_by)
SELECT 'RICE_PEST_YSB_001', k.id, 'Maharashtra: 5% affected tillers or on average one egg mass per square metre (printed page 36)', 'corroborating', 'Claude (AI assistant)'
FROM public.knowledge_sources k
WHERE k.source_code = 'MPKV_KRISHI_DARSHANI_2026'
  AND NOT EXISTS (SELECT 1 FROM public.rule_source_evidence x WHERE x.rule_id = 'RICE_PEST_YSB_001' AND x.source_id = k.id);

-- Read-only check: rows_ready must be 2.
SELECT count(*) AS rows_ready FROM public.system_config WHERE (config_key = 'pest_limit_by_region' AND config_value #>> '{IN-MH,RICE_PEST_YSB_001}' LIKE '5\% dead hearts%') OR (config_key = 'threshold_unit_words' AND config_value ? '5% dead hearts OR 1 egg mass/m²');
