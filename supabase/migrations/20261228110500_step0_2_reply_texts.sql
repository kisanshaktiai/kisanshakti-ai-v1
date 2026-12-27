-- STEP 0, FILE 2 of 3. Run after file 1 and before the ai-agriculture-chat deploy.
--
-- What: the farmer texts and one setting that the new chat code reads from system_config (mr, hi, en):
--   could_not_check_reply      a turn failed inside the system: no advice, please send again
--   no_running_crop_reply      the land has no running crop with a sowing date
--   likely_cause_reply         a likely cause, not sure, no advice
--   spray_threshold_text       shown instead of a pesticide until the threshold is checked
--   spray_threshold_unknown_text  the same, when the threshold is not stored in usable form
--   spray_threshold_gate       which product classes wait for the threshold, and the rule categories (pest) whose product
--                              also waits while the rule does not say if a threshold applies (etl_applicable is empty)
-- and one changed sentence in evidence_caution_gate: an unclear cause no longer offers an organic product.
--
-- No DELETE, no DROP. Safe to run twice. A text you have edited yourself is not overwritten.
-- Undo: UPDATE public.system_config SET config_value = jsonb_set(config_value, '{enabled}', 'false') WHERE config_key = 'spray_threshold_gate';
-- Answers affected: land without a crop, unclear problem, pest answers with a pesticide, failed turns.

INSERT INTO public.system_config (config_key, config_value, description) VALUES
  ('could_not_check_reply_mr', '"माफ करा, तांत्रिक अडचणीमुळे तुमचा प्रश्न मला आत्ता तपासता आला नाही, म्हणून मी कोणताही सल्ला देत नाही. कृपया थोड्या वेळाने तोच प्रश्न पुन्हा पाठवा."'::jsonb, 'ai-agriculture-chat: reply when a turn failed inside the system. No farming advice.'),
  ('could_not_check_reply_hi', '"माफ़ कीजिए, तकनीकी दिक्कत के कारण मैं अभी आपका सवाल जाँच नहीं पाया, इसलिए कोई सलाह नहीं दे रहा हूँ। कृपया थोड़ी देर बाद वही सवाल फिर भेजें।"'::jsonb, 'ai-agriculture-chat: reply when a turn failed inside the system. No farming advice.'),
  ('could_not_check_reply_en', '"Sorry, I could not check your question just now because of a technical problem, so I am not giving any advice. Please send the same question again after some time."'::jsonb, 'ai-agriculture-chat: reply when a turn failed inside the system. No farming advice.'),
  ('no_running_crop_reply_mr', '"या शेतात सध्या चालू पिकाची नोंद पेरणीच्या तारखेसह नाही, म्हणून मी योग्य सल्ला देऊ शकत नाही. या शेतात कोणते पीक आहे आणि पेरणी किंवा लागवड कोणत्या तारखेला केली? कृपया ॲपमध्ये या शेतासाठी ही माहिती भरा आणि मग तुमचा प्रश्न पुन्हा विचारा."'::jsonb, 'ai-agriculture-chat: reply when the chosen land has no running crop, or no stage can be known because the sowing date is missing.'),
  ('no_running_crop_reply_hi', '"इस खेत में अभी चल रही फसल की जानकारी बुवाई की तारीख के साथ दर्ज नहीं है, इसलिए मैं सही सलाह नहीं दे सकता। इस खेत में कौन सी फसल है और बुवाई या रोपाई किस तारीख को हुई? कृपया ऐप में इस खेत के लिए यह जानकारी भरें और फिर अपना सवाल दोबारा पूछें।"'::jsonb, 'ai-agriculture-chat: reply when the chosen land has no running crop, or no stage can be known because the sowing date is missing.'),
  ('no_running_crop_reply_en', '"No running crop with a sowing date is recorded for this land, so I cannot give correct advice. Which crop is on this land, and on what date was it sown or planted? Please fill this in for the land in the app, then ask your question again."'::jsonb, 'ai-agriculture-chat: reply when the chosen land has no running crop, or no stage can be known because the sowing date is missing.'),
  ('likely_cause_reply_mr', '"तुम्ही सांगितलेल्या लक्षणांवरून तुमच्या {crop} पिकात हे कारण असू शकते: {cause}. पण हे अजून नक्की नाही, म्हणून आत्ता काहीही फवारू किंवा टाकू नका. पिकाच्या बाधित भागाचा स्पष्ट फोटो पाठवा किंवा पीक जवळच्या कृषी अधिकाऱ्यांना दाखवा."'::jsonb, 'ai-agriculture-chat: the likely cause when the signs are not enough to be sure and no rule of that cause fits today. No advice. Placeholders {cause} {crop} {das}.'),
  ('likely_cause_reply_hi', '"आपके बताए लक्षणों से आपकी {crop} फसल में यह कारण हो सकता है: {cause}। पर यह अभी पक्का नहीं है, इसलिए अभी कुछ भी न छिड़कें और न डालें। फसल के प्रभावित भाग की साफ़ फोटो भेजें या फसल नज़दीकी कृषि अधिकारी को दिखाएँ।"'::jsonb, 'ai-agriculture-chat: the likely cause when the signs are not enough to be sure and no rule of that cause fits today. No advice. Placeholders {cause} {crop} {das}.'),
  ('likely_cause_reply_en', '"From the signs you told me, this may be the cause on your {crop}: {cause}. It is not sure yet, so do not spray or apply anything now. Please send a clear photo of the affected part, or show the crop to your nearest agriculture officer."'::jsonb, 'ai-agriculture-chat: the likely cause when the signs are not enough to be sure and no rule of that cause fits today. No advice. Placeholders {cause} {crop} {das}.'),
  ('spray_threshold_text_mr', '"आत्ता कीटकनाशक फवारू नका. आधी शेतात वेगवेगळ्या ठिकाणी जाऊन मोजणी करा. फवारणीची गरज फक्त ही मर्यादा गाठल्यावर असते: {threshold}. मर्यादा गाठली असेल तर मोजलेला आकडा कृषी अधिकाऱ्यांना सांगा आणि औषध त्यांच्या सल्ल्याने व लेबलप्रमाणेच वापरा."'::jsonb, 'ai-agriculture-chat advisor card: shown in place of a pesticide while the threshold of the rule is not checked. Placeholder {threshold}.'),
  ('spray_threshold_text_hi', '"अभी कीटनाशक न छिड़कें। पहले खेत में अलग-अलग जगह जाकर गिनती करें। छिड़काव की ज़रूरत तभी है जब यह सीमा पहुँच जाए: {threshold}। सीमा पहुँच गई हो तो गिनती कृषि अधिकारी को बताएँ और दवा उनकी सलाह और लेबल के अनुसार ही इस्तेमाल करें।"'::jsonb, 'ai-agriculture-chat advisor card: shown in place of a pesticide while the threshold of the rule is not checked. Placeholder {threshold}.'),
  ('spray_threshold_text_en', '"Do not spray a pesticide yet. First count in different places of the field. A spray is needed only when this limit is reached: {threshold}. If it is reached, tell the count to your agriculture officer and use a product only on their advice and as the label says."'::jsonb, 'ai-agriculture-chat advisor card: shown in place of a pesticide while the threshold of the rule is not checked. Placeholder {threshold}.'),
  ('spray_threshold_unknown_text_mr', '"आत्ता कीटकनाशक फवारू नका. कीड ठरावीक मर्यादेपेक्षा जास्त असेल तरच फवारणीची गरज असते आणि या किडीची ती मर्यादा माझ्याकडे नीट नोंदलेली नाही. शेतात वेगवेगळ्या ठिकाणी मोजणी करा आणि तो आकडा कृषी अधिकाऱ्यांना दाखवा."'::jsonb, 'ai-agriculture-chat advisor card: shown in place of a pesticide when the rule needs a threshold check but its limit is not stored in usable form.'),
  ('spray_threshold_unknown_text_hi', '"अभी कीटनाशक न छिड़कें। छिड़काव की ज़रूरत तभी है जब कीट तय सीमा से ज़्यादा हों, और इस कीट की वह सीमा मेरे पास ठीक से दर्ज नहीं है। खेत में अलग-अलग जगह गिनती करें और वह संख्या कृषि अधिकारी को दिखाएँ।"'::jsonb, 'ai-agriculture-chat advisor card: shown in place of a pesticide when the rule needs a threshold check but its limit is not stored in usable form.'),
  ('spray_threshold_unknown_text_en', '"Do not spray a pesticide yet. A spray is needed only when the pest is above its limit, and I do not have that limit in a usable form. Count in different places of the field and show the number to your agriculture officer."'::jsonb, 'ai-agriculture-chat advisor card: shown in place of a pesticide when the rule needs a threshold check but its limit is not stored in usable form.'),
  ('spray_threshold_gate', '{"enabled": true, "input_classes": ["synthetic", "mixed_synthetic"], "hold_when_class_missing": true, "threshold_needed_categories": ["pest", "proactive_pest"]}'::jsonb, 'ai-agriculture-chat advisor card: which product classes wait for the threshold check. Read by decision/spray-gate.ts.')
ON CONFLICT (config_key) DO NOTHING;

UPDATE public.system_config
SET config_value = jsonb_set(config_value, '{withheld_action}', to_jsonb('Do not spray or apply anything yet. First confirm the problem: check the crop for the signs listed here, or send a photo. Continue the normal care of the crop until then.'::text)), updated_at = now()
WHERE config_key = 'evidence_caution_gate'
  AND config_value ->> 'withheld_action' = 'Do not spray a chemical yet. First confirm the problem: check the crop for the signs listed here, or send a photo. Continue the normal care of the crop until then. If an organic option is given here, it can be used.';

-- Read-only check: every row should say present = true.
SELECT k AS config_key, (s.config_key IS NOT NULL) AS present, left(s.config_value::text, 80) AS starts_with
FROM unnest(ARRAY['could_not_check_reply_mr', 'could_not_check_reply_hi', 'could_not_check_reply_en', 'no_running_crop_reply_mr', 'no_running_crop_reply_hi', 'no_running_crop_reply_en', 'likely_cause_reply_mr', 'likely_cause_reply_hi', 'likely_cause_reply_en', 'spray_threshold_text_mr', 'spray_threshold_text_hi', 'spray_threshold_text_en', 'spray_threshold_unknown_text_mr', 'spray_threshold_unknown_text_hi', 'spray_threshold_unknown_text_en', 'spray_threshold_gate']) AS k
LEFT JOIN public.system_config s ON s.config_key = k ORDER BY k;

SELECT config_value ->> 'withheld_action' AS unclear_cause_sentence FROM public.system_config WHERE config_key = 'evidence_caution_gate';
