-- STEP 0, FILE 3 of 3. DO NOT RUN BEFORE THE OWNER HAS READ AND APPROVED THE TEXT (a doctor's check is advised).
-- Until it is run, the chat keeps its old poisoning behaviour, with the known misses and false alarms.
--
-- Sources:
--   1800 116 117, 24 hours, toll free; do not wait, take the person to a hospital: National Poisons Information
--     Centre, AIIMS New Delhi (aiims.edu, page updated 28 January 2015). Please call the number once before going live.
--   112: India's single emergency number (Ministry of Home Affairs).
--   No forced vomiting unless a doctor says so, nothing by mouth to an unconscious person, take off clothes, wash:
--     NIPHM / DPPQS AESA IPM packages (read only as search extracts; the PDF files could not be opened).
--   Eyes 15 minutes, show the container: KVK Yavatmal, on Vikaspedia.
-- CONFLICT: the KVK Yavatmal page and TNAU advise causing vomiting. The central text above advises against it, and
--   the central text is used here.
--
-- No DELETE, no DROP. Safe to run twice. A text you have edited yourself is not overwritten.
-- Undo: UPDATE public.system_config SET config_value = jsonb_set(config_value, '{enabled}', 'false') WHERE config_key = 'emergency_first_aid_gate';
-- Answers affected: any message that reports pesticide in the body, eyes or mouth, or sickness after spraying.

INSERT INTO public.system_config (config_key, config_value, description) VALUES
  ('emergency_first_aid_text_mr', '"हे तातडीचे आहे. आधी माणसाची काळजी घ्या, शेतीचा सल्ला नंतर.\n1. लगेच 112 वर फोन करा आणि माणसाला जवळच्या दवाखान्यात न्या. त्रास वाढण्याची वाट पाहू नका.\n2. राष्ट्रीय विष माहिती केंद्र, एम्स दिल्ली (24 तास, मोफत): 1800 116 117.\n3. डॉक्टरांनी सांगितल्याशिवाय उलटी करायला लावू नका. बेशुद्ध माणसाला तोंडाने काहीही देऊ नका.\n4. औषध लागलेले कपडे काढा आणि अंग भरपूर पाण्याने धुवा. डोळ्यात गेले असेल तर डोळे 15 मिनिटे स्वच्छ पाण्याने धुवा.\n5. औषधाची बाटली किंवा पाकीट डॉक्टरांना दाखवा."'::jsonb, 'ai-agriculture-chat: first-aid text shown before every other step when a message reports pesticide poisoning. Approved by the owner before use.'),
  ('emergency_first_aid_text_hi', '"यह आपात स्थिति है। पहले व्यक्ति की देखभाल करें, खेती की सलाह बाद में।\n1. तुरंत 112 पर फ़ोन करें और व्यक्ति को नज़दीकी अस्पताल ले जाएँ। तकलीफ़ बढ़ने का इंतज़ार न करें।\n2. राष्ट्रीय विष सूचना केंद्र, एम्स दिल्ली (24 घंटे, मुफ़्त): 1800 116 117.\n3. डॉक्टर के कहे बिना उल्टी न करवाएँ। बेहोश व्यक्ति को मुँह से कुछ भी न दें।\n4. दवा लगे कपड़े उतारें और शरीर को खूब पानी से धोएँ। आँख में गई हो तो आँखें 15 मिनट साफ़ पानी से धोएँ।\n5. दवा की बोतल या पैकेट डॉक्टर को दिखाएँ।"'::jsonb, 'ai-agriculture-chat: first-aid text shown before every other step when a message reports pesticide poisoning. Approved by the owner before use.'),
  ('emergency_first_aid_text_en', '"This is an emergency. Take care of the person first, farming advice later.\n1. Call 112 now and take the person to the nearest hospital. Do not wait for the trouble to get worse.\n2. National Poisons Information Centre, AIIMS Delhi (24 hours, toll free): 1800 116 117.\n3. Do not make the person vomit unless a doctor says so. Give nothing by mouth to an unconscious person.\n4. Take off clothes that have the chemical on them and wash the body with plenty of water. If it went into the eyes, wash the eyes with clean water for 15 minutes.\n5. Show the bottle or packet of the chemical to the doctor."'::jsonb, 'ai-agriculture-chat: first-aid text shown before every other step when a message reports pesticide poisoning. Approved by the owner before use.'),
  ('emergency_first_aid_gate', '{"enabled": true, "groups": {"poisoned": ["विषबाधा", "विषबाधेने", "विष प्यायला", "विष प्यायली", "विष प्यायले", "विष घेतले", "विष पिले", "ज़हर खा*", "जहर खा*", "ज़हर पी*", "जहर पी*", "poisoned", "drank poison", "took poison", "swallowed poison"], "chemical": ["औषध*", "फवार*", "कीटकनाशक*", "तणनाशक*", "बुरशीनाशक*", "कीटनाशक*", "खरपतवारनाशक*", "फफूंदनाशक*", "दवा", "दवाई", "छिड़क*", "छिडक*", "spray*", "pesticide*", "insecticide*", "herbicide*", "weedicide*", "fungicide*", "chemical*"], "taken_in": ["पोटात गेले", "पोटात गेल*", "तोंडात गेल*", "डोळ्यात गेल*", "डोळ्यांत गेल*", "नाकात गेल*", "प्यायले", "प्यायला", "प्यायली", "पिले", "गिळ*", "पी लिया", "पी ली", "पी गया", "पी गई", "निगल*", "पेट में चल*", "पेट में गई", "पेट में गया", "मुँह में चल*", "मुंह में चल*", "आँख में चल*", "आंख में चल*", "आँख में गई", "आंख में गई", "swallow*", "drank", "inhaled", "in my eye", "in my eyes", "in his eyes", "in her eyes", "in the eyes", "in my mouth", "in his mouth", "in her mouth"], "body_sign": ["चक्कर*", "बेशुद्ध*", "बेहोश*", "मळमळ*", "उलट्या", "उलटी होत आहे", "उलटी झाली", "उल्टी हो रही है", "उल्टियाँ*", "उल्टियां*", "उल्टी हुई", "जी मिचला*", "श्वास घेता", "साँस लेने", "सांस लेने", "vomiting", "vomited", "dizz*", "unconscious", "fainted", "nausea*", "breathless*"]}, "rules": [["poisoned"], ["chemical", "taken_in"], ["chemical", "body_sign"]]}'::jsonb, 'ai-agriculture-chat: words and rules that decide whether a message reports pesticide poisoning. Read by decision/emergency-gate.ts.')
ON CONFLICT (config_key) DO NOTHING;

-- Read-only check: every row should say present = true.
SELECT k AS config_key, (s.config_key IS NOT NULL) AS present, left(s.config_value::text, 80) AS starts_with
FROM unnest(ARRAY['emergency_first_aid_text_mr', 'emergency_first_aid_text_hi', 'emergency_first_aid_text_en', 'emergency_first_aid_gate']) AS k
LEFT JOIN public.system_config s ON s.config_key = k ORDER BY k;
