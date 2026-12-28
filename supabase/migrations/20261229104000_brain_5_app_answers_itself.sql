-- DECISION BRAIN, FILE 5. Run after files 1 to 4 and before the ai-agriculture-chat deploy.
--
-- What: no reply of the chat sends the farmer to an agriculture officer any more. The app answers itself.
--   1 the reply texts that ended in "ask your agriculture officer" are replaced (mr, hi, en)
--   2 settings of decision/expert-answer.ts, used only where no approved rule fits: the AI picks stored facts by number and
--     the app shows the stored fact. The AI may write text itself only for the question types in ai_text_intents, with a label,
--     and never a number, dose, product, fertiliser, pest or disease
--   3 13 rule texts that said "consult KVK" or "ask your officer" lose those words. No product, dose or limit is changed.
--     Kept: the soil laboratory address, the CCI and Cotton Mission service points, and reporting a zero-tolerance cane disease.
--
-- No DELETE, no DROP. Safe to run twice. A text you have edited yourself (one that names no officer) is not overwritten.
-- To stop all text written by the AI, set ai_text_intents to [] in the row expert_answer.
-- Answers affected: a cause without a treatment rule, signs without a cause, a pest that is not counted yet, and questions
-- without an approved rule.

INSERT INTO public.system_config (config_key, config_value, description) VALUES
  ('confirmed_cause_no_advice_mr', '"तुम्ही सांगितलेल्या लक्षणांवरून तुमच्या {crop} पिकात संभाव्य कारण आहे: {cause}. पिकाच्या सध्याच्या अवस्थेत (दिवस {das}) यासाठी औषध सुचवत नाही."'::jsonb, 'ai-agriculture-chat: the cause is clear and no approved treatment rule fits today; the expert answer follows.'),
  ('confirmed_cause_no_advice_hi', '"आपके बताए लक्षणों से आपकी {crop} फसल में संभावित कारण है: {cause}। फसल की वर्तमान अवस्था (दिन {das}) पर इसके लिए दवा नहीं सुझा रहा हूँ।"'::jsonb, 'ai-agriculture-chat: the cause is clear and no approved treatment rule fits today; the expert answer follows.'),
  ('confirmed_cause_no_advice_en', '"From the signs you told me, the likely cause on your {crop} is: {cause}. I am not suggesting a product for it at the present stage of the crop (day {das})."'::jsonb, 'ai-agriculture-chat: the cause is clear and no approved treatment rule fits today; the expert answer follows.'),
  ('likely_cause_reply_mr', '"तुम्ही सांगितलेल्या लक्षणांवरून तुमच्या {crop} पिकात हे कारण असू शकते: {cause}. हे अजून नक्की नाही, म्हणून आत्ता औषध फवारू नका. नक्की करण्यासाठी बाधित भागाचा स्पष्ट फोटो पाठवा."'::jsonb, 'ai-agriculture-chat: the cause is likely, not sure.'),
  ('likely_cause_reply_hi', '"आपके बताए लक्षणों से आपकी {crop} फसल में यह कारण हो सकता है: {cause}। यह अभी पक्का नहीं है, इसलिए अभी दवा न छिड़कें। पक्का करने के लिए प्रभावित भाग की साफ़ फोटो भेजें।"'::jsonb, 'ai-agriculture-chat: the cause is likely, not sure.'),
  ('likely_cause_reply_en', '"From the signs you told me, this may be the cause on your {crop}: {cause}. It is not sure yet, so do not spray a product now. To make sure, send a clear photo of the affected part."'::jsonb, 'ai-agriculture-chat: the cause is likely, not sure.'),
  ('no_cause_found_reply_mr', '"समजले: {signs}. {crop} पिकात याचे कारण नक्की करण्यासाठी बाधित भागाचा स्पष्ट फोटो पाठवा."'::jsonb, 'ai-agriculture-chat: the signs lead to no cause; the expert answer follows.'),
  ('no_cause_found_reply_hi', '"समझ गया: {signs}। {crop} फसल में इसका कारण पक्का करने के लिए प्रभावित भाग की साफ़ फोटो भेजें।"'::jsonb, 'ai-agriculture-chat: the signs lead to no cause; the expert answer follows.'),
  ('no_cause_found_reply_en', '"Noted: {signs}. To find the exact cause on your {crop}, please send a clear photo of the affected part."'::jsonb, 'ai-agriculture-chat: the signs lead to no cause; the expert answer follows.'),
  ('spray_threshold_text_mr', '"आत्ता कीटकनाशक फवारू नका. आधी शेतात वेगवेगळ्या ठिकाणी जाऊन मोजणी करा. फवारणीची गरज फक्त ही मर्यादा गाठल्यावर असते: {threshold}. मोजणी झाली की मला पुन्हा सांगा, मी पुढचा उपाय सांगेन."'::jsonb, 'ai-agriculture-chat: the pest has not been counted yet.'),
  ('spray_threshold_text_hi', '"अभी कीटनाशक न छिड़कें। पहले खेत में अलग-अलग जगह जाकर गिनती करें। छिड़काव की ज़रूरत तभी है जब यह सीमा पहुँच जाए: {threshold}। गिनती हो जाए तो मुझे फिर बताएँ, मैं आगे का उपाय बताऊँगा।"'::jsonb, 'ai-agriculture-chat: the pest has not been counted yet.'),
  ('spray_threshold_text_en', '"Do not spray a pesticide yet. First count in different places of the field. A spray is needed only when this limit is reached: {threshold}. Tell me again when you have counted, and I will give you the next step."'::jsonb, 'ai-agriculture-chat: the pest has not been counted yet.'),
  ('spray_threshold_unknown_text_mr', '"आत्ता कीटकनाशक फवारू नका. कीड जास्त प्रमाणात असेल तरच फवारणीची गरज असते. शेतात वेगवेगळ्या ठिकाणी पाहणी करा आणि कीड वाढताना दिसली तर मला फोटो पाठवा."'::jsonb, 'ai-agriculture-chat: no limit is stored for this pest.'),
  ('spray_threshold_unknown_text_hi', '"अभी कीटनाशक न छिड़कें। छिड़काव की ज़रूरत तभी है जब कीट ज़्यादा हों। खेत में अलग-अलग जगह देखें और कीट बढ़ते दिखें तो मुझे फोटो भेजें।"'::jsonb, 'ai-agriculture-chat: no limit is stored for this pest.'),
  ('spray_threshold_unknown_text_en', '"Do not spray a pesticide yet. A spray is needed only when there are many pests. Look in different places of the field, and send me a photo if you see them increasing."'::jsonb, 'ai-agriculture-chat: no limit is stored for this pest.'),
  ('question_no_data_reply_mr', '"तुमचा प्रश्न मला समजला, पण याचे अचूक उत्तर आत्ता देता आले नाही. तुम्हाला नेमके काय करायचे आहे किंवा शेतात काय दिसते ते थोडे सविस्तर सांगा, म्हणजे मी मदत करू शकेन."'::jsonb, 'ai-agriculture-chat: last resort, when neither a rule nor the expert answer could reply.'),
  ('question_no_data_reply_hi', '"मैं आपका सवाल समझ गया, पर इसका सही जवाब अभी नहीं दे सका। आप क्या करना चाहते हैं या खेत में क्या दिख रहा है, थोड़ा विस्तार से बताएँ, ताकि मैं मदद कर सकूँ।"'::jsonb, 'ai-agriculture-chat: last resort, when neither a rule nor the expert answer could reply.'),
  ('question_no_data_reply_en', '"I understood your question, but I could not give an exact answer just now. Tell me a little more about what you want to do or what you see in the field, so that I can help."'::jsonb, 'ai-agriculture-chat: last resort, when neither a rule nor the expert answer could reply.'),
  ('ai_general_note_mr', '"सूचना: ही AI ने लिहिलेली सर्वसाधारण माहिती आहे, तपासलेला शेती सल्ला नाही."'::jsonb, 'ai-agriculture-chat: label above every text that the AI wrote itself (decision/expert-answer.ts).'),
  ('ai_general_note_hi', '"सूचना: यह AI की लिखी सामान्य जानकारी है, जाँची हुई खेती सलाह नहीं।"'::jsonb, 'ai-agriculture-chat: label above every text that the AI wrote itself (decision/expert-answer.ts).'),
  ('ai_general_note_en', '"Note: this is general information written by AI, not checked farming advice."'::jsonb, 'ai-agriculture-chat: label above every text that the AI wrote itself (decision/expert-answer.ts).'),
  ('expert_answer', '{"enabled": true, "max_facts": 6, "min_fit": 0.7, "ai_text_intents": ["SOIL_TESTING_QUERY", "COST_ESTIMATION_QUERY", "YIELD_FORECAST_QUERY", "POST_HARVEST_HANDLING"]}'::jsonb, 'ai-agriculture-chat, used only where no approved rule fits. The AI picks stored facts by number. ai_text_intents = the only question types for which the AI may write general text itself (no number, product, fertiliser, pest or disease). Empty list = the AI never writes.'),
  ('question_facts_enough', '["MARKET_PRICE_QUERY", "WEATHER_ADVISORY", "CROP_STAGE_IDENTIFICATION", "VARIETY_SELECTION_QUERY", "SEED_SELECTION", "NDVI_ALERT_QUERY", "IRRIGATION_SCHEDULING_QUERY", "COTTON_IRRIGATION_QUERY"]'::jsonb, 'ai-agriculture-chat question lane: question types whose live facts are the whole answer. For other types the expert answer is added when no approved rule fits.')
ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value, description = EXCLUDED.description, updated_at = now()
WHERE public.system_config.config_value::text ~* 'officer|agriculture assistant|Krishi Vigyan|अधिका|सहाय्यक|सहायक|विज्ञान';

UPDATE public.system_config SET config_value = jsonb_set(config_value, '{warning}', '"Waiting period before harvest: not published for this product on this crop. Read the product label before you buy, and do not spray close to harvest."'::jsonb), updated_at = now()
WHERE config_key = 'phi_warning_gate' AND config_value ->> 'warning' ~* 'officer';

-- READ THIS LIST AS: rule, OLD words that are searched and REMOVED, NEW words. The farmer never sees the old words after the run.
UPDATE public.decision_rules d SET action_text = replace(d.action_text, v.old_words, v.new_words)
FROM (VALUES
  ('GROUNDNUT_DIS_HEXACONAZOLE_FORMULATION_WARNING_001', 'ask your extension officer to confirm the product''s own label first.', 'first read on the product''s own label that groundnut is listed.'),
  ('GROUNDNUT_PEST_LEAF_MINER_MONITORING_NIPHM_001', 'and ask your extension officer which threshold applies locally before deciding to treat.', 'and count again after a few days before deciding to treat.'),
  ('GROUNDNUT_PEST_SPODOPTERA_MONITORING_NIPHM_001', 'and ask your extension officer which threshold applies locally before deciding to treat.', 'and count again after a few days before deciding to treat.'),
  ('SC_DISEASE_LEAF_SCALD_001', ' — consult local KVK for state-specific list', ''),
  ('SC_DISEASE_YELLOW_LEAF_001', ' — consult local SAU/KVK for state-specific lists', ''),
  ('SC_DISEASE_YELLOW_LEAF_MGMT_002', 'Consult local SAU/KVK for region-specific tolerant variety list', 'Choose a tolerant variety for the next planting'),
  ('SC_MATURE_FLOWER_001', ' (consult local KVK)', ''),
  ('SC_SEEDLING_PEST_INSUFFICIENT_DATA', '(4) CONSULT — local KVK extension officer or sugar mill agronomist with photos.', '(4) SEND the photos in this chat.'),
  ('SUGARCANE_ESTAB_GREEN_MANURE_TN_001', ', so ask your agricultural officer which green manure to use', ''),
  ('SUGARCANE_PLANT_BASAL_NPK_TN_001', ', so ask your agricultural officer for them', ''),
  ('SUGARCANE_RIPENER_METASILICATE_TN_001', 'Ask your cane development officer or state department before using any ripener, and follow the label on the product you are actually sold.', 'Follow the label on the product you are actually sold.'),
  ('SUGARCANE_SAFETY_BANNED_ACTIVES_BLOCK_001', 'do not act on it and ask your extension officer for a currently registered alternative.', 'do not act on it. Ask me for a registered alternative.'),
  ('WHEAT_WEED_TANK_MIX_HERBICIDES_001', ' — always consult local KVK', '')
) AS v(rule_id, old_words, new_words)
WHERE d.rule_id = v.rule_id AND position(v.old_words IN d.action_text) > 0;

-- Read-only check: texts_ready must be 23, texts_that_send_away and rules_that_send_away must be 0.
SELECT (SELECT count(*) FROM public.system_config WHERE config_key IN ('confirmed_cause_no_advice_mr', 'confirmed_cause_no_advice_hi', 'confirmed_cause_no_advice_en', 'likely_cause_reply_mr', 'likely_cause_reply_hi', 'likely_cause_reply_en', 'no_cause_found_reply_mr', 'no_cause_found_reply_hi', 'no_cause_found_reply_en', 'spray_threshold_text_mr', 'spray_threshold_text_hi', 'spray_threshold_text_en', 'spray_threshold_unknown_text_mr', 'spray_threshold_unknown_text_hi', 'spray_threshold_unknown_text_en', 'question_no_data_reply_mr', 'question_no_data_reply_hi', 'question_no_data_reply_en', 'ai_general_note_mr', 'ai_general_note_hi', 'ai_general_note_en', 'expert_answer', 'question_facts_enough')) AS texts_ready,
  (SELECT count(*) FROM public.system_config WHERE (config_key IN ('confirmed_cause_no_advice_mr', 'confirmed_cause_no_advice_hi', 'confirmed_cause_no_advice_en', 'likely_cause_reply_mr', 'likely_cause_reply_hi', 'likely_cause_reply_en', 'no_cause_found_reply_mr', 'no_cause_found_reply_hi', 'no_cause_found_reply_en', 'spray_threshold_text_mr', 'spray_threshold_text_hi', 'spray_threshold_text_en', 'spray_threshold_unknown_text_mr', 'spray_threshold_unknown_text_hi', 'spray_threshold_unknown_text_en', 'question_no_data_reply_mr', 'question_no_data_reply_hi', 'question_no_data_reply_en', 'ai_general_note_mr', 'ai_general_note_hi', 'ai_general_note_en', 'expert_answer', 'question_facts_enough') OR config_key = 'phi_warning_gate') AND config_value::text ~* 'officer|agriculture assistant|Krishi Vigyan|अधिका|सहाय्यक|सहायक|विज्ञान') AS texts_that_send_away,
  (SELECT count(*) FROM public.decision_rules d JOIN (VALUES
  ('GROUNDNUT_DIS_HEXACONAZOLE_FORMULATION_WARNING_001', 'ask your extension officer to confirm the product''s own label first.', 'first read on the product''s own label that groundnut is listed.'),
  ('GROUNDNUT_PEST_LEAF_MINER_MONITORING_NIPHM_001', 'and ask your extension officer which threshold applies locally before deciding to treat.', 'and count again after a few days before deciding to treat.'),
  ('GROUNDNUT_PEST_SPODOPTERA_MONITORING_NIPHM_001', 'and ask your extension officer which threshold applies locally before deciding to treat.', 'and count again after a few days before deciding to treat.'),
  ('SC_DISEASE_LEAF_SCALD_001', ' — consult local KVK for state-specific list', ''),
  ('SC_DISEASE_YELLOW_LEAF_001', ' — consult local SAU/KVK for state-specific lists', ''),
  ('SC_DISEASE_YELLOW_LEAF_MGMT_002', 'Consult local SAU/KVK for region-specific tolerant variety list', 'Choose a tolerant variety for the next planting'),
  ('SC_MATURE_FLOWER_001', ' (consult local KVK)', ''),
  ('SC_SEEDLING_PEST_INSUFFICIENT_DATA', '(4) CONSULT — local KVK extension officer or sugar mill agronomist with photos.', '(4) SEND the photos in this chat.'),
  ('SUGARCANE_ESTAB_GREEN_MANURE_TN_001', ', so ask your agricultural officer which green manure to use', ''),
  ('SUGARCANE_PLANT_BASAL_NPK_TN_001', ', so ask your agricultural officer for them', ''),
  ('SUGARCANE_RIPENER_METASILICATE_TN_001', 'Ask your cane development officer or state department before using any ripener, and follow the label on the product you are actually sold.', 'Follow the label on the product you are actually sold.'),
  ('SUGARCANE_SAFETY_BANNED_ACTIVES_BLOCK_001', 'do not act on it and ask your extension officer for a currently registered alternative.', 'do not act on it. Ask me for a registered alternative.'),
  ('WHEAT_WEED_TANK_MIX_HERBICIDES_001', ' — always consult local KVK', '')
  ) AS v(rule_id, old_words, new_words) ON d.rule_id = v.rule_id WHERE position(v.old_words IN d.action_text) > 0) AS rules_that_send_away;
