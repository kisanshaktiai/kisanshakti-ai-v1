-- Wheat and sugarcane: stage knowledge from land preparation to after harvest,
-- and crop-age conditions for three sugarcane causes.
--
-- WHAT THIS ADDS
--   1. crop_stage_knowledge: 6 wheat rows and 9 sugarcane rows for stages that had no row
--      (the chat had nothing to say at these stages).
--   2. hypothesis_conditions: a crop-age row for sugarcane wilt, grassy shoot and pokkah boeng.
--      They are not required rows: a wrong age only lowers the cause, it never removes it.
--
-- SOURCES (each read in this work session)
--   MPKV Krishi Darshani 2026, printed pages 46-50 (wheat) and 85-99 (sugarcane); the fact numbers
--   in each row's source point to docs/decision-brain/audit-v2/krishi-darshani-2026-facts.csv.
--   TNAU Agritech Portal, crop protection pages for sugarcane pests and diseases (fetched 31 Dec 2026).
--
-- RULES KEPT
--   No dose, product or waiting period is in these rows: those come only from decision_rules.
--   Nothing is changed or deleted. Safe to run twice (existing rows are left as they are).
--
-- CHAT ANSWERS THIS CAN AFFECT
--   Wheat and sugarcane lands at: land preparation, pre-sowing or planting, sugarcane early growth,
--   nursery, vegetative, ratoon, harvest and after harvest; wheat booting and heading.
--   Sugarcane diagnosis where wilt, grassy shoot or pokkah boeng is one of the causes.

BEGIN;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('wheat', 'land_preparation', ARRAY[]::text[],
  'At sowing the soil must have enough moisture. If it does not, first irrigate the land and harrow it when it reaches workable moisture.',
  'Mix well rotted farmyard manure or compost in the soil before sowing.',
  ARRAY[]::text[],
  ARRAY[]::text[],
  ARRAY['For irrigated wheat choose heavy and deep soil with good drainage.', 'In medium soil a good yield can be taken if farmyard manure and chemical fertilisers are used.', 'After the kharif crop is removed, plough the land 15 to 20 cm deep with an iron plough.', 'Then give 3 to 4 passes of the harrow and make the soil fine.', 'Looking at the slope of the land, make beds 2.5 to 4 metres wide and 7 to 25 metres long.']::text[],
  ARRAY['Wheat on light soil, as far as possible.']::text[],
  'MPKV Krishi Darshani 2026, p.46-47 (facts b1, b2, b25, b31, b32)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('wheat', 'pre_sowing', ARRAY['SOWING']::text[],
  'Sow wheat after wetting the field and reaching workable moisture.',
  'Give the first part of the fertiliser at sowing and the second part of nitrogen 21 days after sowing.',
  ARRAY['Aphid, jassid and shoot fly: attack up to three weeks after sowing can cause more damage.']::text[],
  ARRAY['Rust: to avoid rust, sow only the rust resistant varieties developed by the university.']::text[],
  ARRAY['The right time for timely sowing of irrigated wheat is the first fortnight of November.', 'Sow wheat grown under protective irrigation, with 1 to 2 irrigations, from 25 October to 5 November.', 'When irrigated wheat is sown late after 15 November, yield falls for each fortnight of delay.', 'Sow timely irrigated wheat with 20 cm between two rows.', 'Sow late irrigated wheat with 18 cm between two rows.', 'Sow wheat shallow, that is 5 to 6 cm deep, for good germination.', 'Sow wheat in one direction only, so that interculture is easy.', 'Before sowing treat the seed with the combined biofertiliser culture of Azotobacter, phosphate solubilising bacteria and potash mobilising bacteria.']::text[],
  ARRAY['Sowing wheat after 15 December, because it is not profitable.', 'Criss-cross sowing.']::text[],
  'MPKV Krishi Darshani 2026, p.47-50 (facts b14-b17, b23, b26-b30, b35, b53, b62, b67)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('wheat', 'booting', ARRAY[]::text[],
  'The water sensitive stages of wheat are crown root at 18 to 20 days, maximum tillering at 30 to 35 days, jointing at 45 to 50 days, flowering at 60 to 65 days, milk stage at 80 to 85 days and grain filling at 95 to 100 days after sowing. After sowing irrigate at intervals of generally 18 to 21 days.',
  'Along with the recommended nutrients, a spray of soluble fertiliser 19:19:19 is recommended at 55 and 70 days after sowing for irrigated wheat in Maharashtra.',
  ARRAY['Aphid']::text[],
  ARRAY['Black rust', 'Orange rust', 'Blight', 'Black point of grain']::text[],
  ARRAY['On medium to heavy soil the crop needs 4 to 5 irrigations.', 'Black and orange rust can cut wheat yield by up to 90 percent, so look at the leaves and stem for rust.']::text[],
  ARRAY['Missing the irrigation at a water sensitive stage.']::text[],
  'MPKV Krishi Darshani 2026, p.48-50 (facts b41, b53, b54, b62, b67)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('wheat', 'heading', ARRAY[]::text[],
  'The water sensitive stages of wheat are crown root at 18 to 20 days, maximum tillering at 30 to 35 days, jointing at 45 to 50 days, flowering at 60 to 65 days, milk stage at 80 to 85 days and grain filling at 95 to 100 days after sowing. After sowing irrigate at intervals of generally 18 to 21 days.',
  '',
  ARRAY['Aphid']::text[],
  ARRAY['Black rust', 'Orange rust', 'Blight', 'Black point of grain']::text[],
  ARRAY['Compared with the yield under enough water, wheat yield falls by 41 percent with only one irrigation and by 20 percent with two irrigations.', 'Black and orange rust can cut wheat yield by up to 90 percent, so look at the leaves and stem for rust.']::text[],
  ARRAY['Missing the irrigation at the milk stage and at grain filling.']::text[],
  'MPKV Krishi Darshani 2026, p.49-50 (facts b53, b54, b58, b62, b67)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('wheat', 'harvest', ARRAY[]::text[],
  '',
  '',
  ARRAY[]::text[],
  ARRAY[]::text[],
  ARRAY['Harvest wheat on time as soon as it is ready.', 'Grain moisture at harvest should be 15 percent.', 'Thresh with a machine, or harvest and thresh with a combine harvester.']::text[],
  ARRAY['Delay in harvest after the crop is ready.']::text[],
  'MPKV Krishi Darshani 2026, p.50 (fact b72)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('wheat', 'post_harvest', ARRAY['STORAGE']::text[],
  '',
  '',
  ARRAY['Weevil in stored grain']::text[],
  ARRAY[]::text[],
  ARRAY['Dry the seed in the sun before storage.', 'To control weevil in stored wheat seed, mix sweet flag (vekhand) powder in the sun dried seed.']::text[],
  ARRAY[]::text[],
  'MPKV Krishi Darshani 2026, p.50 (fact b70)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'land_preparation', ARRAY['PRE_PLANTING', 'PRE_SOWING']::text[],
  '',
  'Give half of the well rotted farmyard manure at the second ploughing before planting and the other half before opening furrows. If farmyard manure is not available, use green manure crops such as sunn hemp or dhaincha.',
  ARRAY[]::text[],
  ARRAY['Whip smut, grassy shoot, stalk rot and red rot spread by seed cane, so take healthy seed cane.']::text[],
  ARRAY['Plant adsali sugarcane from 15 July to 15 August.', 'Plant pre-seasonal sugarcane from 15 October to 30 November.', 'Plant suru sugarcane from 15 December to 15 February.', 'Choose well drained, medium to heavy soil, 1 to 1.5 metre deep, with pH 7.5 to 8.', 'Organic carbon of the soil should be more than 0.65 percent.', 'To break the hard soil layer, plough once every 3 years with a sub-soiler, along the slope.', 'For green manure sow sunn hemp or dhaincha 3 months before, and bury it in the soil after 55 days when flowers are seen.', 'In medium to heavy soil open furrows at 120 to 150 cm distance.', 'A 5 feet furrow is good for machine interculture, spraying, harvest and trash mulching in ratoon.', 'Use healthy, tender, thick, juicy, genetically pure setts with long internodes, 9 to 11 months old, from a seed nursery.', 'Take new seed cane from the nursery every 3 years.']::text[],
  ARRAY[]::text[],
  'MPKV Krishi Darshani 2026, p.85-89, 96 (facts e1-e3, e5-e7, e36, e41, e60-e63, e224)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'planting', ARRAY['POST_PLANTING', 'PRE_GERMINATION', 'POST_IRRIGATION']::text[],
  'For adsali cane do dry planting, with setts placed in the dry furrow. For pre-seasonal and suru cane do wet planting. At the germination stage each irrigation is 2 acre-cm.',
  'Give the first part of nitrogen with phosphorus and potash at planting. For phosphorus use single super phosphate as far as possible, then no separate sulphur is needed.',
  ARRAY['Termites: poor germination of setts after planting, and setts hollow inside that may be filled with soil.']::text[],
  ARRAY['Sett rot (pineapple disease): diseased setts may rot before germination.', 'Pineapple disease, wilt and red rot spread by soil.']::text[],
  ARRAY['Plant with one-bud or two-bud setts.', 'When two-bud setts are planted, keep 15 cm between two setts.', 'Before planting dip the setts for 30 minutes in the solution of Acetobacter and phosphate solubilising bacteria culture.', 'Sett treatment with Acetobacter and phosphate and potash solubilising bacteria saves a part of the nitrogen, phosphorus and potash.']::text[],
  ARRAY[]::text[],
  'MPKV Krishi Darshani 2026, p.87-91, 96 (facts e38, e40, e42-e44, e65, e71, e77, e85, e139, e224); TNAU Agritech Portal, crop protection pages (sugarcane) (termites, sett rot)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'early_growth', ARRAY['SEEDLING', 'ESTABLISHMENT']::text[],
  'The germination stage lasts 1.5 to 2 months and each irrigation is 2 acre-cm. Irrigate every 8 to 10 days in summer, 14 to 15 days in the rainy season and 18 to 20 days in winter, by season and need. Up to big earthing up give light irrigations.',
  'Give the second part of nitrogen 6 to 8 weeks after planting. Plan the fertiliser splits at earthing up.',
  ARRAY['Early shoot borer: dead heart in 1 to 3 months old crop, which can be easily pulled out.', 'Termites: yellowing and drying of outer leaves first, then the inner leaves.']::text[],
  ARRAY['Sett rot (pineapple disease): shoots may die after reaching a height of about 6 to 12 inches.']::text[],
  ARRAY['Do small earthing up at 6 to 8 weeks.', 'For early shoot borer put Trichogramma chilonis cards and pheromone traps in the field.', 'When trash is used as mulch, the next irrigation can be given 8 to 10 days later and water is saved.']::text[],
  ARRAY[]::text[],
  'MPKV Krishi Darshani 2026, p.89-91, 97 (facts e66, e72, e78, e131, e136-e139, e241); TNAU Agritech Portal, crop protection pages (sugarcane) (early shoot borer, termites, sett rot)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'settling_nursery', ARRAY['TRANSPLANTING']::text[],
  'In the Phule Supercane Nursery, water enough after placing the setts, then water daily with a can or micro sprinkler after the cover is removed.',
  '',
  ARRAY[]::text[],
  ARRAY[]::text[],
  ARRAY['Use 30 to 35 days old seedlings raised in plastic trays with cocopeat and pure, healthy seed cane from the nursery.', 'Seedlings raised by the Phule Supercane Nursery method are planted at 21 to 28 days.', 'The Phule Supercane Nursery medium for one-bud setts is soil and farmyard manure or vermicompost in equal parts.', 'Cover the nursery bed with cane trash and black plastic for 7 days, then remove the cover.', 'Treat the setts with biofertiliser bacteria before the nursery.']::text[],
  ARRAY[]::text[],
  'MPKV Krishi Darshani 2026, p.88 (facts e51, e53, e54, e56)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'vegetative', ARRAY['EARLY_TILLERING']::text[],
  'The tillering stage is from 2 to 4 months and each irrigation is 3 to 4 acre-cm. Irrigate every 8 to 10 days in summer, 14 to 15 days in the rainy season and 18 to 20 days in winter, by season and need.',
  'Give the third part of nitrogen 12 to 16 weeks after planting, and the last part of nitrogen with phosphorus and potash at big earthing up.',
  ARRAY['Early shoot borer: dead heart in 1 to 3 months old crop.', 'Internode borer: caterpillars attack sugarcane plants after 3 months of planting.', 'White grub: yellowing and wilting of leaves, and affected canes come off easily when pulled.']::text[],
  ARRAY['Grassy shoot: thin papery white young leaves at the top of the cane in the young crop of 3 to 4 months.', 'Pokkah boeng: three to seven months old plant crops are most susceptible.']::text[],
  ARRAY['Do big earthing up at 12 to 16 weeks.', 'Use a tractor implement for interculture.', 'For white grub put light traps in the field.']::text[],
  ARRAY[]::text[],
  'MPKV Krishi Darshani 2026, p.89-91, 98 (facts e67, e68, e73, e74, e79, e80, e131, e137, e140, e248); TNAU Agritech Portal, crop protection pages (sugarcane) (borers, white grub, grassy shoot, pokkah boeng)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'harvest', ARRAY['PRE_HARVEST']::text[],
  'At the maturity stage each irrigation is 2 to 3 acre-cm.',
  '',
  ARRAY[]::text[],
  ARRAY[]::text[],
  ARRAY['Harvest suru sugarcane at 12 to 13 months.', 'Harvest pre-seasonal sugarcane at 14 to 15 months.', 'Harvest adsali sugarcane at 16 to 18 months.', 'It is profitable to keep the ratoon of cane harvested up to 15 February.', 'Ratoon of cane harvested from September to October gives more yield.']::text[],
  ARRAY['Keeping a ratoon of cane harvested after 15 February, because early shoot borer attack is heavy in a later ratoon.']::text[],
  'MPKV Krishi Darshani 2026, p.85, 91-93 (facts e4, e143, e157-e159, e188, e189)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'post_harvest', ARRAY[]::text[],
  '',
  '',
  ARRAY[]::text[],
  ARRAY[]::text[],
  ARRAY['Keep a ratoon only of planted cane that gave a good yield and has enough canes.', 'For the ratoon the soil should be fertile and well drained.', 'After harvest push the trash from the stubbles aside into the furrow, so that sunlight falls on the stubbles and shoots come strong.', 'If stubbles are tall, cut them at ground level with a sharp cane knife or a stubble shaver.', 'If the cane is cut by a harvesting machine, pushing trash aside and cutting stubbles are not needed.', 'When the ratoon is to be removed, spread the trash evenly, cut it fine and bury it with a plough, and it rots well in 2 to 3 months.']::text[],
  ARRAY['Burning the trash.', 'Taking the trash out of the field.', 'Keeping a ratoon after February.']::text[],
  'MPKV Krishi Darshani 2026, p.93-96 (facts e190, e192, e197-e199, e206, e222, e223)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'early_ratoon', ARRAY['RATOON_INIT']::text[],
  'At the first irrigation of the ratoon see that water reaches everywhere, as trash slows it. If trash is thick, press it into the wet soil of the furrow so that it touches soil and starts to rot.',
  'Give the first fertiliser dose of the ratoon 3 to 4 days after irrigation when the soil is workable, and finish within 15 days. Place it with a crowbar in holes 15 to 20 cm deep on the side of the ridge, 10 to 15 cm from the stubbles and 30 cm apart.',
  ARRAY['Early shoot borer: attack is heavy in a ratoon kept late.']::text[],
  ARRAY['Pokkah boeng: in ratoon even a one month old crop is affected.']::text[],
  ARRAY['Push the trash from the stubbles aside into the furrow.', 'Cut tall stubbles at ground level for strong shoots from below the soil and more tillers.', 'Where gaps are more than 45 cm, plant seedlings raised in plastic trays at the second irrigation.']::text[],
  ARRAY['Burning the trash.', 'Leaving trash on the stubbles.', 'Broadcasting chemical fertiliser.', 'Using too much water.']::text[],
  'MPKV Krishi Darshani 2026, p.93-94 (facts e188, e191, e197-e199, e202, e203); TNAU Agritech Portal, crop protection pages (sugarcane) (pokkah boeng)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.crop_stage_knowledge
  (crop_code, growth_stage, aliases, water, fertilizer, pest_watch, disease_watch, critical_actions, avoid_actions, source, reviewed_by_agronomist, reviewed_at)
VALUES ('sugarcane', 'ratoon', ARRAY[]::text[],
  'With trash mulch the ratoon gives a good yield with 12 to 14 irrigations, where the usual method needs 26 to 28. Increase the interval between irrigations to one and a half times the usual. With trash mulch the crop can stand 40 to 45 days without water.',
  'Give the second fertiliser dose of the ratoon at 135 days, with a crowbar on the opposite side, then irrigate as usual. The total fertiliser of the ratoon is given in 2 equal splits.',
  ARRAY['White grub: damage is seen more in the ratoon crop than in the plant crop.']::text[],
  ARRAY['Ratoon stunting: affected plants are stunted, most severe in stubble and ratoon crops.', 'Whip smut: profuse sprouting of lateral buds with narrow, erect leaves, especially in the ratoon crop.']::text[],
  ARRAY['With trash mulch no interculture, breaking of ridges or earthing up is needed in the ratoon.', 'Pull out weeds that come and put them on the trash in the field.', 'The ratoon becomes ready 1 to 1.5 months earlier than planted cane.', 'Keep a ratoon only if the cane will be harvested at the age of 12 to 14 months.']::text[],
  ARRAY['Burning the trash.', 'Broadcasting chemical fertiliser.']::text[],
  'MPKV Krishi Darshani 2026, p.93-95 (facts e193, e194, e197, e204, e218, e220, e221); TNAU Agritech Portal, crop protection pages (sugarcane) (white grub, ratoon stunting, smut)', true, now())
ON CONFLICT (crop_code, growth_stage) DO NOTHING;

INSERT INTO public.hypothesis_conditions
  (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT 'SC_WILT', 'DAS_RANGE', 'days_since_sowing', 'GT', '{"min": 120, "source_id": "500dc1a2-31f6-40ed-a33a-a7e11eb0018e", "basis": "TNAU sugarcane_d6: first symptoms become apparent only when the plant has grown for about 4-5 months"}'::jsonb, false, false, 1.0
WHERE EXISTS (SELECT 1 FROM public.hypothesis_master m WHERE m.hypothesis_id = 'SC_WILT')
  AND NOT EXISTS (SELECT 1 FROM public.hypothesis_conditions c WHERE c.hypothesis_id = 'SC_WILT' AND c.condition_type = 'DAS_RANGE');

INSERT INTO public.hypothesis_conditions
  (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT 'SC_GRASSY_SHOOT', 'DAS_RANGE', 'days_since_sowing', 'GT', '{"min": 90, "source_id": "500dc1a2-31f6-40ed-a33a-a7e11eb0018e", "basis": "TNAU sugarcane_d8: initial symptom appears in the young crop of 3-4 months age"}'::jsonb, false, false, 1.0
WHERE EXISTS (SELECT 1 FROM public.hypothesis_master m WHERE m.hypothesis_id = 'SC_GRASSY_SHOOT')
  AND NOT EXISTS (SELECT 1 FROM public.hypothesis_conditions c WHERE c.hypothesis_id = 'SC_GRASSY_SHOOT' AND c.condition_type = 'DAS_RANGE');

INSERT INTO public.hypothesis_conditions
  (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT 'SC_POKKAH_BOENG', 'DAS_RANGE', 'days_since_sowing', 'BETWEEN', '{"min": 30, "max": 210, "source_id": "500dc1a2-31f6-40ed-a33a-a7e11eb0018e", "basis": "TNAU sugarcane_pokkah_boe: three to seven months old plant crops are most susceptible; in ratoon one month old crops are affected"}'::jsonb, false, false, 1.0
WHERE EXISTS (SELECT 1 FROM public.hypothesis_master m WHERE m.hypothesis_id = 'SC_POKKAH_BOENG')
  AND NOT EXISTS (SELECT 1 FROM public.hypothesis_conditions c WHERE c.hypothesis_id = 'SC_POKKAH_BOENG' AND c.condition_type = 'DAS_RANGE');

COMMIT;

-- READ-ONLY CHECK. Expected: 18 rows, every one with status OK.
SELECT 'stage row' AS what, w.crop || ' / ' || w.stage AS item,
       CASE WHEN k.id IS NULL THEN 'MISSING' WHEN coalesce(k.source,'') = '' THEN 'NO SOURCE' ELSE 'OK' END AS status
FROM (VALUES ('wheat','land_preparation'), ('wheat','pre_sowing'), ('wheat','booting'), ('wheat','heading'), ('wheat','harvest'), ('wheat','post_harvest'), ('sugarcane','land_preparation'), ('sugarcane','planting'), ('sugarcane','early_growth'), ('sugarcane','settling_nursery'), ('sugarcane','vegetative'), ('sugarcane','harvest'), ('sugarcane','post_harvest'), ('sugarcane','early_ratoon'), ('sugarcane','ratoon')) AS w(crop, stage)
LEFT JOIN public.crop_stage_knowledge k ON k.crop_code = w.crop AND k.growth_stage = w.stage
UNION ALL
SELECT 'crop-age row', h.id,
       CASE WHEN EXISTS (SELECT 1 FROM public.hypothesis_conditions c WHERE c.hypothesis_id = h.id AND c.condition_type = 'DAS_RANGE') THEN 'OK' ELSE 'MISSING' END
FROM (VALUES ('SC_WILT'),('SC_GRASSY_SHOOT'),('SC_POKKAH_BOENG')) AS h(id)
ORDER BY 1, 2;
