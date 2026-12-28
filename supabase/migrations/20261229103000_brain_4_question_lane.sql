-- DECISION BRAIN, FILE 4 of 4. Run before the ai-agriculture-chat deploy.
--
-- What: settings of the question lane, which answers questions that report no problem on the crop (price, weather, variety,
-- when to spray, seed treatment ...) from approved rules and live tables:
--   question_fact_sources      which live facts are shown for a question type
--   question_rule_scope        which rule categories are offered to the AI for a question type
--   market_commodity_codes     MSAMB commodity codes of each crop in market_prices
--   question_no_data_reply     the honest reply when nothing is stored (mr, hi, en)
-- and a second AI model for reading the farmer's message (brain.nlu had only one, so one timeout lost the farmer's signs).
-- The second model is the one brain.classify already uses.
--
-- No DELETE, no DROP. Safe to run twice. A setting you have edited yourself is not overwritten.
-- Answers affected: every question that is not about a problem on the crop.

INSERT INTO public.system_config (config_key, config_value, description) VALUES
  ('question_fact_sources', '{"MARKET_PRICE_QUERY": ["price"], "WEATHER_ADVISORY": ["forecast"], "SPRAY_TIMING_QUERY": ["forecast"], "VARIETY_SELECTION_QUERY": ["variety"], "SEED_SELECTION": ["variety"], "HARVEST_TIMING": ["harvest_date", "forecast"], "CROP_MATURITY_QUERY": ["harvest_date"], "COTTON_HARVEST_TIMING_QUERY": ["harvest_date", "forecast"], "CROP_STAGE_IDENTIFICATION": ["stage", "harvest_date"], "CROP_HEALTH_DASHBOARD": ["stage", "field_view", "forecast"], "NDVI_ALERT_QUERY": ["field_view"], "PROACTIVE_SCHEDULE_QUERY": ["stage", "forecast"], "POST_HARVEST_HANDLING": ["harvest_date"], "YIELD_FORECAST_QUERY": ["stage", "field_view"]}'::jsonb, 'ai-agriculture-chat question lane: which live facts are shown for a question type. Readers: price, forecast, variety, stage, harvest_date, field_view (decision/field-facts.ts).'),
  ('question_rule_scope', '{"SEED_SETT_TREATMENT": ["planting_material", "planting_practice", "planting", "organic", "management", "nutrition"], "WEATHER_ADVISORY": ["weather", "stress_weather", "proactive_weather"], "SPRAY_TIMING_QUERY": ["application_timing", "weather", "safety"], "WEED_PROBLEM": ["weed"], "PROACTIVE_SCHEDULE_QUERY": ["management", "nutrition", "irrigation", "weed", "soil", "ipm", "harvest", "best_practice"], "CROP_HEALTH_DASHBOARD": ["monitoring", "proactive_monitoring", "ipm"], "IPM_STRATEGY_QUERY": ["ipm", "pest", "organic", "proactive_pest", "management"], "CHEMICAL_SAFETY_QUERY": ["safety"], "COTTON_FERTILIZER_PLAN_QUERY": ["nutrition"], "COTTON_IRRIGATION_QUERY": ["irrigation"], "COTTON_HARVEST_TIMING_QUERY": ["harvest"], "POST_HARVEST_HANDLING": ["harvest", "management"], "MARKET_PRICE_QUERY": ["economics"], "SUBSIDY_SCHEME_INFO": ["economics"], "CROP_INSURANCE": ["economics"], "EQUIPMENT_USAGE": ["management", "economics"], "SUGAR_FACTORY_LOGISTICS": ["harvest", "economics"], "NEXT_CROP_RECOMMENDATION": ["crop_rotation", "soil", "management"], "CROP_STAGE_IDENTIFICATION": ["stage_advisory"]}'::jsonb, 'ai-agriculture-chat question lane: extra rule categories offered to the AI for a question type, added to direct_intent_rule_scope.'),
  ('market_commodity_codes', '{"wheat": ["02009"], "rice": ["02007"], "jowar": ["02011"], "bajra": ["02002"], "maize": ["02015"], "soybean": ["04017"], "cotton": ["01001"], "onion": ["08035"], "tomato": ["08071"], "brinjal": ["08078"], "chilli": ["10013"], "potato": ["08007"], "chickpea": ["03006"], "pigeon_pea": ["03020"], "green_gram": ["03016"], "black_gram": ["03022"], "sunflower": ["04018"], "okra": ["08009"]}'::jsonb, 'ai-agriculture-chat question lane: commodity codes of the market_prices table (MSAMB) for each crop code.'),
  ('question_no_data_reply_mr', '"तुमचा प्रश्न मला समजला, पण याचे अचूक उत्तर आत्ता देता आले नाही. तुम्हाला नेमके काय करायचे आहे किंवा शेतात काय दिसते ते थोडे सविस्तर सांगा, म्हणजे मी मदत करू शकेन."'::jsonb, 'ai-agriculture-chat: last resort, when neither a rule nor the expert answer could reply.'),
  ('question_no_data_reply_hi', '"मैं आपका सवाल समझ गया, पर इसका सही जवाब अभी नहीं दे सका। आप क्या करना चाहते हैं या खेत में क्या दिख रहा है, थोड़ा विस्तार से बताएँ, ताकि मैं मदद कर सकूँ।"'::jsonb, 'ai-agriculture-chat: last resort, when neither a rule nor the expert answer could reply.'),
  ('question_no_data_reply_en', '"I understood your question, but I could not give an exact answer just now. Tell me a little more about what you want to do or what you see in the field, so that I can help."'::jsonb, 'ai-agriculture-chat: last resort, when neither a rule nor the expert answer could reply.')
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO public.ai_task_route_step (task_key, step_no, model_key)
SELECT 'brain.nlu', 2, s.model_key FROM public.ai_task_route_step s
WHERE s.task_key = 'brain.classify' AND s.step_no = 2
  AND NOT EXISTS (SELECT 1 FROM public.ai_task_route_step x WHERE x.task_key = 'brain.nlu' AND (x.step_no = 2 OR x.model_key = s.model_key));

-- Read-only check: every row should say present = true.
SELECT k AS config_key, (s.config_key IS NOT NULL) AS present, left(s.config_value::text, 80) AS starts_with
FROM unnest(ARRAY['question_fact_sources', 'question_rule_scope', 'market_commodity_codes', 'question_no_data_reply_mr', 'question_no_data_reply_hi', 'question_no_data_reply_en']) AS k
LEFT JOIN public.system_config s ON s.config_key = k ORDER BY k;

SELECT task_key, step_no, model_key FROM public.ai_task_route_step WHERE task_key = 'brain.nlu' ORDER BY step_no;
