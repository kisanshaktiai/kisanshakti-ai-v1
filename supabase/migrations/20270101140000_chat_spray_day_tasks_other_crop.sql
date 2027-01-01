-- Chat settings for four kinds of question that got a general answer (found in the real chats of 30 and 31 December 2026).
--
--   "Give me a fixed day to spray"     now reads the field's own forecast against the stored wind and rain limits (new source: spray_day).
--   "What work do I do tomorrow?"      now reads the land's own crop plan (new source: due_tasks), then the stage.
--   "When do I harvest?"               the weather of the next days is added by the code only when the harvest is near.
--   "I want to grow apple here"        gets a clear sentence about the crop he named, not advice for the crop that stands there.
--
-- Run this, then deploy ai-agriculture-chat. The old function ignores the new names, so the order is not critical.
-- Changes 4 settings in system_config and adds 1. Nothing is deleted. Safe to run twice. Ends with a read-only check.

BEGIN;

UPDATE public.system_config
SET config_value = config_value
      || '{"SPRAY_TIMING_QUERY": ["spray_day"], "PROACTIVE_SCHEDULE_QUERY": ["due_tasks", "stage"], "HARVEST_TIMING": ["harvest_date"], "COTTON_HARVEST_TIMING_QUERY": ["harvest_date"]}'::jsonb,
    updated_at = now()
WHERE config_key = 'question_fact_sources';

-- These live facts answer the question by themselves.
UPDATE public.system_config
SET config_value = (SELECT jsonb_agg(DISTINCT x) FROM jsonb_array_elements_text(
      config_value || '["SPRAY_TIMING_QUERY", "PROACTIVE_SCHEDULE_QUERY", "HARVEST_TIMING", "CROP_MATURITY_QUERY"]'::jsonb) AS x),
    updated_at = now()
WHERE config_key = 'question_facts_enough' AND jsonb_typeof(config_value) = 'array';

INSERT INTO public.system_config (config_key, config_value, description)
VALUES ('spray_day_products', '["FUNGICIDE", "PESTICIDE"]'::jsonb,
        'decision/field-facts.ts: the product kinds whose strictest wind and rain limits (spray_max_wind_kmh, spray_max_rain_probability_pct) decide a suitable spray day')
ON CONFLICT (config_key) DO NOTHING;

UPDATE public.system_config
SET config_value = jsonb_set(jsonb_set(jsonb_set(config_value,
      '{mr,named_crop_no_data}', to_jsonb('{crop}: या भागात या पिकाच्या लागवडीची तपासलेली शिफारस माझ्याकडे नाही, म्हणून मी अंदाजाने सल्ला देणार नाही.'::text)),
      '{hi,named_crop_no_data}', to_jsonb('{crop}: इस इलाके में इस फसल की खेती की जाँची हुई सिफारिश मेरे पास नहीं है, इसलिए मैं अंदाज़े से सलाह नहीं दूँगा।'::text)),
      '{en,named_crop_no_data}', to_jsonb('{crop}: I have no checked recommendation for growing this crop in this area, so I will not guess.'::text)),
    updated_at = now()
WHERE config_key = 'land_room_texts';

COMMIT;

-- READ-ONLY CHECK. Expected: 4 rows, all OK.
SELECT 1 AS n, 'question sources' AS what,
       CASE WHEN config_value->'SPRAY_TIMING_QUERY' ? 'spray_day' AND config_value->'PROACTIVE_SCHEDULE_QUERY' ? 'due_tasks' THEN 'OK' ELSE 'CHECK' END AS status
FROM public.system_config WHERE config_key = 'question_fact_sources'
UNION ALL
SELECT 2, 'answers that stand by themselves',
       CASE WHEN config_value ?& ARRAY['SPRAY_TIMING_QUERY', 'PROACTIVE_SCHEDULE_QUERY', 'HARVEST_TIMING'] THEN 'OK' ELSE 'CHECK' END
FROM public.system_config WHERE config_key = 'question_facts_enough'
UNION ALL
SELECT 3, 'spray day products', CASE WHEN count(*) = 1 THEN 'OK' ELSE 'MISSING' END FROM public.system_config WHERE config_key = 'spray_day_products'
UNION ALL
SELECT 4, 'text for a crop we have no data for (3 languages)',
       CASE WHEN config_value->'mr' ? 'named_crop_no_data' AND config_value->'hi' ? 'named_crop_no_data' AND config_value->'en' ? 'named_crop_no_data' THEN 'OK' ELSE 'CHECK' END
FROM public.system_config WHERE config_key = 'land_room_texts'
ORDER BY n;
