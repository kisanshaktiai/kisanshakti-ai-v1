-- Wheat varieties recommended in MPKV Krishi Darshani 2026 (Maharashtra): 10 varieties.
-- Every value is copied from the improved-varieties table of the wheat chapter, printed pages 46-47,
-- read from the page images on 2026-12-20. Marathi text is rendered into English; numbers are as printed.
-- Yield is printed in quintals per hectare; the per-acre figure is that value divided by 2.471.
-- NOT printed in that table, and therefore left empty: parentage, release year, variety class, seed rate.
-- The breeder is not printed either: company_id follows the institute code inside the variety's own
-- designation (NIAW / NIDW = MPKV Niphad, MACS = Agharkar Research Institute, PDKV / AKAW = PDKV Akola).
--
-- Fills the same tables the earlier variety loads fill: master_products, master_product_variety_crops,
-- variety_cultivation_agronomy, variety_resistance, variety_source_references, variety_translations.
-- Additive. Safe to run twice. No DROP, no UPDATE, no DELETE. Batch: wheat_mpkv_krishi_darshani_2026_12_20
-- Rollback (no delete): UPDATE public.master_products SET status = 'inactive'
--                        WHERE metadata->>'load_batch' = 'wheat_mpkv_krishi_darshani_2026_12_20';

-- 1. Variety master
INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '0d5c17f2-de82-44cd-8c5b-4104084a4a7b', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-NIAW-1994', 'Wheat Phule Samadhan (NIAW 1994)', 'गेहूं फुले समाधान (एन.आय.ए.डब्लू. 1994)', 'गहू फुले समाधान (एन.आय.ए.डब्लू. 1994)', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'NIAW-1994', 108, 122, 20.2,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat Phule Samadhan (NIAW 1994) is a bread wheat (sarbati) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 108-122 days. Yield as printed: 45-50 q/ha. Sowing condition as printed: recommended for irrigated timely sowing as well as late sowing. Features as printed: rust resistant; higher yield potential.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "फुले समाधान (एन.आय.ए.डब्लू. 1994)", "wheat_type_as_printed": "bread wheat (sarbati)", "duration_as_printed": "108-122 days", "yield_published": "45-50 q/ha", "yield_per_acre_basis": "upper printed value 50 q/ha divided by 2.471", "sowing_condition_as_printed": "recommended for irrigated timely sowing as well as late sowing", "features_as_printed": ["rust resistant", "higher yield potential"], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "irrigated", "recommended_areas_published": "recommended for irrigated timely sowing as well as late sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-NIAW-1994');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '0d5c17f2-de82-44cd-8c5b-4104084a4a7b', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-NIAW-3624', 'Wheat Phule Anupam (NIAW 3624)', 'गेहूं फुले अनुपम (एन.आय.ए.डब्लू. 3624)', 'गहू फुले अनुपम (एन.आय.ए.डब्लू. 3624)', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'NIAW-3624', 105, 110, 14.2,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat Phule Anupam (NIAW 3624) is a bread wheat (sarbati) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 105-110 days. Yield as printed: 30-35 q/ha (with one irrigation). Sowing condition as printed: recommended for restricted irrigation, timely sowing. Features as printed: rust resistant; excellent for chapati.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "फुले अनुपम (एन.आय.ए.डब्लू. 3624)", "wheat_type_as_printed": "bread wheat (sarbati)", "duration_as_printed": "105-110 days", "yield_published": "30-35 q/ha (with one irrigation)", "yield_per_acre_basis": "upper printed value 35 q/ha divided by 2.471", "sowing_condition_as_printed": "recommended for restricted irrigation, timely sowing", "features_as_printed": ["rust resistant", "excellent for chapati"], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "restricted_irrigation", "recommended_areas_published": "recommended for restricted irrigation, timely sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-NIAW-3624');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '0d5c17f2-de82-44cd-8c5b-4104084a4a7b', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-NIAW-4028', 'Wheat Phule Anurag (NIAW 4028)', 'गेहूं फुले अनुराग (एन.आय.ए.डब्लू. 4028)', 'गहू फुले अनुराग (एन.आय.ए.डब्लू. 4028)', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'NIAW-4028', 105, 110, 14.2,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat Phule Anurag (NIAW 4028) is a bread wheat (sarbati) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 105-110 days. Yield as printed: 30-35 q/ha (with one irrigation). Sowing condition as printed: recommended for restricted irrigation, timely sowing. Features as printed: resistant to leaf blight (karpa); excellent for chapati.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "फुले अनुराग (एन.आय.ए.डब्लू. 4028)", "wheat_type_as_printed": "bread wheat (sarbati)", "duration_as_printed": "105-110 days", "yield_published": "30-35 q/ha (with one irrigation)", "yield_per_acre_basis": "upper printed value 35 q/ha divided by 2.471", "sowing_condition_as_printed": "recommended for restricted irrigation, timely sowing", "features_as_printed": ["resistant to leaf blight (karpa)", "excellent for chapati"], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "restricted_irrigation", "recommended_areas_published": "recommended for restricted irrigation, timely sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-NIAW-4028');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '0d5c17f2-de82-44cd-8c5b-4104084a4a7b', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-NIAW-3170', 'Wheat Phule Satwik (NIAW 3170)', 'गेहूं फुले सात्विक (एन.आय.ए.डब्लू. 3170)', 'गहू फुले सात्विक (एन.आय.ए.डब्लू. 3170)', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'NIAW-3170', 103, 108, 16.2,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat Phule Satwik (NIAW 3170) is a bread wheat (sarbati) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 103-108 days. Yield as printed: 35-40 q/ha (with one irrigation). Sowing condition as printed: restricted irrigation, timely sowing. Features as printed: biscuit spread factor above 10; rust resistant.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "फुले सात्विक (एन.आय.ए.डब्लू. 3170)", "wheat_type_as_printed": "bread wheat (sarbati)", "duration_as_printed": "103-108 days", "yield_published": "35-40 q/ha (with one irrigation)", "yield_per_acre_basis": "upper printed value 40 q/ha divided by 2.471", "sowing_condition_as_printed": "restricted irrigation, timely sowing", "features_as_printed": ["biscuit spread factor above 10", "rust resistant"], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "restricted_irrigation", "recommended_areas_published": "restricted irrigation, timely sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-NIAW-3170');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '0d5c17f2-de82-44cd-8c5b-4104084a4a7b', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-NIAW-1415', 'Wheat Netravati (NIAW 1415)', 'गेहूं नेत्रावती (एन.आय.ए.डब्लू. 1415)', 'गहू नेत्रावती (एन.आय.ए.डब्लू. 1415)', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'NIAW-1415', 110, 120, 12.1,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat Netravati (NIAW 1415) is a bread wheat (sarbati) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 110-120 days. Yield as printed: 25-30 q/ha. Sowing condition as printed: released for restricted irrigation with timely sowing, and also for rainfed sowing.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "नेत्रावती (एन.आय.ए.डब्लू. 1415)", "wheat_type_as_printed": "bread wheat (sarbati)", "duration_as_printed": "110-120 days", "yield_published": "25-30 q/ha", "yield_per_acre_basis": "upper printed value 30 q/ha divided by 2.471", "sowing_condition_as_printed": "released for restricted irrigation with timely sowing, and also for rainfed sowing", "features_as_printed": [], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "restricted_irrigation_or_rainfed", "recommended_areas_published": "released for restricted irrigation with timely sowing, and also for rainfed sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-NIAW-1415');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '6c1d5af0-62a6-48ec-8682-30b0ce248786', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-MACS-6222', 'Wheat MACS 6222', 'गेहूं एम.ए.सी.एस. 6222', 'गहू एम.ए.सी.एस. 6222', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'MACS-6222', 105, 110, 20.2,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat MACS 6222 is a bread wheat (sarbati) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 105-110 days. Yield as printed: 45-50 q/ha. Sowing condition as printed: recommended for irrigated timely sowing as well as late sowing. Features as printed: rust resistant.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "एम.ए.सी.एस. 6222", "wheat_type_as_printed": "bread wheat (sarbati)", "duration_as_printed": "105-110 days", "yield_published": "45-50 q/ha", "yield_per_acre_basis": "upper printed value 50 q/ha divided by 2.471", "sowing_condition_as_printed": "recommended for irrigated timely sowing as well as late sowing", "features_as_printed": ["rust resistant"], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "irrigated", "recommended_areas_published": "recommended for irrigated timely sowing as well as late sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-MACS-6222');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT 'bef7af40-3da7-4ded-a95c-5dcfaf8d66c9', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-AKAW-4210-6', 'Wheat PDKV Sardar (AKAW 4210-6)', 'गेहूं पीडीकेव्ही-सरदार (ए.के.ए.डब्लू.-4210-6)', 'गहू पीडीकेव्ही-सरदार (ए.के.ए.डब्लू.-4210-6)', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'AKAW-4210-6', 105, 110, 18.2,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat PDKV Sardar (AKAW 4210-6) is a bread wheat (sarbati) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 105-110 days. Yield as printed: 42-45 q/ha. Sowing condition as printed: recommended for irrigated timely sowing as well as late sowing. Features as printed: rust resistant.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "पीडीकेव्ही-सरदार (ए.के.ए.डब्लू.-4210-6)", "wheat_type_as_printed": "bread wheat (sarbati)", "duration_as_printed": "105-110 days", "yield_published": "42-45 q/ha", "yield_per_acre_basis": "upper printed value 45 q/ha divided by 2.471", "sowing_condition_as_printed": "recommended for irrigated timely sowing as well as late sowing", "features_as_printed": ["rust resistant"], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "irrigated", "recommended_areas_published": "recommended for irrigated timely sowing as well as late sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-AKAW-4210-6');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '0d5c17f2-de82-44cd-8c5b-4104084a4a7b', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-NIDW-1149', 'Wheat NIDW 1149', 'गेहूं एन आय डी डब्ल्यू 1149', 'गहू एन आय डी डब्ल्यू 1149', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'NIDW-1149', 110, 115, 16.2,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat NIDW 1149 is a durum wheat (bansi) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 110-115 days. Yield as printed: 35-40 q/ha. Sowing condition as printed: restricted irrigation, timely sowing. Features as printed: rust resistant; excellent variety for shevaya, kurdaya and pasta.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "एन आय डी डब्ल्यू 1149", "wheat_type_as_printed": "durum wheat (bansi)", "duration_as_printed": "110-115 days", "yield_published": "35-40 q/ha", "yield_per_acre_basis": "upper printed value 40 q/ha divided by 2.471", "sowing_condition_as_printed": "restricted irrigation, timely sowing", "features_as_printed": ["rust resistant", "excellent variety for shevaya, kurdaya and pasta"], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "restricted_irrigation", "recommended_areas_published": "restricted irrigation, timely sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-NIDW-1149');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '6c1d5af0-62a6-48ec-8682-30b0ce248786', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-MACS-4100', 'Wheat MACS Jejuri (MACS 4100)', 'गेहूं एम.ए.सी.एस. जेजुरी (एम.ए.सी.एस. 4100)', 'गहू एम.ए.सी.एस. जेजुरी (एम.ए.सी.एस. 4100)', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'MACS-4100', 102, 105, 20.2,
       ARRAY['Maharashtra','Karnataka']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda','5b8fc3e9-788c-4733-a419-924fce0b290f']::uuid[], '["Maharashtra", "Karnataka"]'::jsonb, 'Wheat MACS Jejuri (MACS 4100) is a durum wheat (bansi) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 102-105 days. Yield as printed: 45-50 q/ha. Sowing condition as printed: released for irrigated timely sowing for the states of Maharashtra and Karnataka. Features as printed: resistant to leaf rust and stem rust; useful for making pasta.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "एम.ए.सी.एस. जेजुरी (एम.ए.सी.एस. 4100)", "wheat_type_as_printed": "durum wheat (bansi)", "duration_as_printed": "102-105 days", "yield_published": "45-50 q/ha", "yield_per_acre_basis": "upper printed value 50 q/ha divided by 2.471", "sowing_condition_as_printed": "released for irrigated timely sowing for the states of Maharashtra and Karnataka", "features_as_printed": ["resistant to leaf rust and stem rust", "useful for making pasta"], "state_basis": "states named in the variety''s own row", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "irrigated", "recommended_areas_published": "released for irrigated timely sowing for the states of Maharashtra and Karnataka"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-MACS-4100');

INSERT INTO public.master_products
  (company_id, category_id, sku, name, label_hi, label_mr, crop_id, product_type, season, recommended_season,
   status, visibility, variety_code, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre,
   state_suitability, state_suitability_ids, recommended_regions, description, metadata,
   agro_ecological_suitability, data_confidence_score, ai_recommendable, availability_status, unit_of_measure)
SELECT '6c1d5af0-62a6-48ec-8682-30b0ce248786', 'b25657f2-0a5e-4379-943e-93ec29ce1293', 'SEED-WHEAT-MACS-2971', 'Wheat MACS 2971', 'गेहूं एम.ए.सी.एस. 2971', 'गहू एम.ए.सी.एस. 2971', '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', 'seed', 'rabi', '["rabi"]'::jsonb,
       'active', 'global', 'MACS-2971', 110, 115, 20.2,
       ARRAY['Maharashtra']::text[], ARRAY['46de3a3f-2d76-4d53-bf57-34085d2d7dda']::uuid[], '["Maharashtra"]'::jsonb, 'Wheat MACS 2971 is a khapli wheat (dicoccum) variety listed among the improved wheat varieties in the 2026 package of practices of Mahatma Phule Krishi Vidyapeeth, Rahuri. Duration 110-115 days. Yield as printed: 46-50 q/ha. Sowing condition as printed: released for irrigated timely sowing. Features as printed: dwarf variety with less lodging; easily digestible, good quality; rust resistant; low glycemic index; grain used for kheer, upma, puranpoli and daliya.', '{"load_batch": "wheat_mpkv_krishi_darshani_2026_12_20", "source": "MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)", "source_code": "MPKV_KRISHI_DARSHANI_2026", "name_as_printed": "एम.ए.सी.एस. 2971", "wheat_type_as_printed": "khapli wheat (dicoccum)", "duration_as_printed": "110-115 days", "yield_published": "46-50 q/ha", "yield_per_acre_basis": "upper printed value 50 q/ha divided by 2.471", "sowing_condition_as_printed": "released for irrigated timely sowing", "features_as_printed": ["dwarf variety with less lodging", "easily digestible, good quality", "rust resistant", "low glycemic index", "grain used for kheer, upma, puranpoli and daliya"], "state_basis": "listed in the improved-varieties table of the Maharashtra state university''s package of practices; the row itself names no state", "company_basis": "institute code inside the variety designation; breeder not printed in the table", "not_printed": ["parentage", "release_year", "variety_class", "seed_rate"]}'::jsonb,
       '{"source": "wheat_mpkv_krishi_darshani_2026_12_20", "season": "rabi", "irrigation_regime": "irrigated", "recommended_areas_published": "released for irrigated timely sowing"}'::jsonb, 80, true, 'available', 'kg'
WHERE NOT EXISTS (SELECT 1 FROM public.master_products WHERE sku = 'SEED-WHEAT-MACS-2971');

-- 2. Link each variety to the wheat crop
INSERT INTO public.master_product_variety_crops (product_id, crop_id, is_primary)
SELECT mp.id, '904d2f06-0a4f-449d-b2cb-2ac51cc27f60', true FROM public.master_products mp
 WHERE mp.sku IN ('SEED-WHEAT-NIAW-1994','SEED-WHEAT-NIAW-3624','SEED-WHEAT-NIAW-4028','SEED-WHEAT-NIAW-3170','SEED-WHEAT-NIAW-1415','SEED-WHEAT-MACS-6222','SEED-WHEAT-AKAW-4210-6','SEED-WHEAT-NIDW-1149','SEED-WHEAT-MACS-4100','SEED-WHEAT-MACS-2971')
ON CONFLICT (product_id, crop_id) DO NOTHING;

-- 3. Duration per variety (the table the schedule generator reads), counted from sowing
INSERT INTO public.variety_cultivation_agronomy
  (variety_id, crop_code, cultivation_method, is_suitable, suitability_note,
   duration_days_min, duration_days_max, duration_reference, source, evidence_tier, is_active)
SELECT mp.id, 'wheat', 'direct_seeded', true,
       'Duration as printed in the variety table; seed rate and spacing are not printed per variety.',
       mp.maturity_days_min, mp.maturity_days_max, 'sowing', 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)', 'C_documented_source', true
  FROM public.master_products mp
 WHERE mp.sku IN ('SEED-WHEAT-NIAW-1994','SEED-WHEAT-NIAW-3624','SEED-WHEAT-NIAW-4028','SEED-WHEAT-NIAW-3170','SEED-WHEAT-NIAW-1415','SEED-WHEAT-MACS-6222','SEED-WHEAT-AKAW-4210-6','SEED-WHEAT-NIDW-1149','SEED-WHEAT-MACS-4100','SEED-WHEAT-MACS-2971')
ON CONFLICT (variety_id, cultivation_method) DO NOTHING;

-- 4. Source reference per variety
INSERT INTO public.variety_source_references (variety_id, ref_type, title, url, publication_year, authority)
SELECT mp.id, 'other', 'Krishi Darshani 2026 - wheat chapter, improved varieties table (printed pages 46-47)',
       'https://mpkv.ac.in/Uploads/Publication/20260725_120158_8d696de12b98586f94302f37cb1884b2.pdf', 2026, 'Mahatma Phule Krishi Vidyapeeth, Rahuri'
  FROM public.master_products mp
 WHERE mp.sku IN ('SEED-WHEAT-NIAW-1994','SEED-WHEAT-NIAW-3624','SEED-WHEAT-NIAW-4028','SEED-WHEAT-NIAW-3170','SEED-WHEAT-NIAW-1415','SEED-WHEAT-MACS-6222','SEED-WHEAT-AKAW-4210-6','SEED-WHEAT-NIDW-1149','SEED-WHEAT-MACS-4100','SEED-WHEAT-MACS-2971')
   AND NOT EXISTS (SELECT 1 FROM public.variety_source_references r WHERE r.variety_id = mp.id AND r.url = 'https://mpkv.ac.in/Uploads/Publication/20260725_120158_8d696de12b98586f94302f37cb1884b2.pdf');

-- 5. Resistance, only where the table prints it
INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', NULL, NULL, 'Rust (type not stated in the source)', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-NIAW-1994'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Rust (type not stated in the source)');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', NULL, NULL, 'Rust (type not stated in the source)', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-NIAW-3624'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Rust (type not stated in the source)');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', NULL, NULL, 'Leaf blight (karpa)', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-NIAW-4028'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Leaf blight (karpa)');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', NULL, NULL, 'Rust (type not stated in the source)', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-NIAW-3170'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Rust (type not stated in the source)');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', NULL, NULL, 'Rust (type not stated in the source)', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-MACS-6222'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Rust (type not stated in the source)');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', NULL, NULL, 'Rust (type not stated in the source)', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-AKAW-4210-6'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Rust (type not stated in the source)');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', NULL, NULL, 'Rust (type not stated in the source)', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-NIDW-1149'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Rust (type not stated in the source)');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', 'wheat_obs_brown_rust', 'wheat_obs_brown_rust', 'Leaf rust', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-MACS-4100'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Leaf rust');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', 'wheat_obs_black_rust', 'wheat_obs_black_rust', 'Stem rust', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-MACS-4100'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Stem rust');

INSERT INTO public.variety_resistance
  (variety_id, threat_type, observation_code, canonical_observation_code, threat_name, resistance_level, score_modifier, source, notes)
SELECT mp.id, 'disease', NULL, NULL, 'Rust (type not stated in the source)', 'R', 0.4, 'MPKV Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66)',
       'As printed in Marathi: resistant. The source gives no score.'
  FROM public.master_products mp
 WHERE mp.sku = 'SEED-WHEAT-MACS-2971'
   AND NOT EXISTS (SELECT 1 FROM public.variety_resistance r WHERE r.variety_id = mp.id AND r.threat_name = 'Rust (type not stated in the source)');

-- 6. Display names and a one-line description in the eight languages the other varieties carry.
--    Hindi and Marathi use the name as printed; the other scripts keep the designation in Latin letters.
INSERT INTO public.variety_translations (variety_id, language_code, display_name, short_description)
SELECT mp.id, x.lang, x.display_name, x.short_description
  FROM (VALUES
  ('SEED-WHEAT-NIAW-1994', 'en', 'Wheat Phule Samadhan (NIAW 1994)', 'Wheat Phule Samadhan (NIAW 1994) is a wheat variety. Duration 108-122 days.'),
  ('SEED-WHEAT-NIAW-1994', 'hi', 'गेहूं फुले समाधान (एन.आय.ए.डब्लू. 1994)', 'गेहूं फुले समाधान (एन.आय.ए.डब्लू. 1994) एक किस्म है। अवधि 108-122 दिन।'),
  ('SEED-WHEAT-NIAW-1994', 'mr', 'गहू फुले समाधान (एन.आय.ए.डब्लू. 1994)', 'गहू फुले समाधान (एन.आय.ए.डब्लू. 1994) हे एक वाण आहे. कालावधी 108-122 दिवस.'),
  ('SEED-WHEAT-NIAW-1994', 'pa', 'ਕਣਕ Phule Samadhan (NIAW 1994)', 'ਕਣਕ Phule Samadhan (NIAW 1994) ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 108-122 ਦਿਨ।'),
  ('SEED-WHEAT-NIAW-1994', 'gu', 'ઘઉં Phule Samadhan (NIAW 1994)', 'ઘઉં Phule Samadhan (NIAW 1994) એક જાત છે. સમયગાળો 108-122 દિવસ.'),
  ('SEED-WHEAT-NIAW-1994', 'ta', 'கோதுமை Phule Samadhan (NIAW 1994)', 'கோதுமை Phule Samadhan (NIAW 1994) ஒரு ரகம் ஆகும். காலம் 108-122 நாட்கள்.'),
  ('SEED-WHEAT-NIAW-1994', 'te', 'గోధుమ Phule Samadhan (NIAW 1994)', 'గోధుమ Phule Samadhan (NIAW 1994) ఒక రకం. కాలపరిమితి 108-122 రోజులు.'),
  ('SEED-WHEAT-NIAW-1994', 'kn', 'ಗೋಧಿ Phule Samadhan (NIAW 1994)', 'ಗೋಧಿ Phule Samadhan (NIAW 1994) ಒಂದು ತಳಿ. ಅವಧಿ 108-122 ದಿನಗಳು.'),
  ('SEED-WHEAT-NIAW-3624', 'en', 'Wheat Phule Anupam (NIAW 3624)', 'Wheat Phule Anupam (NIAW 3624) is a wheat variety. Duration 105-110 days.'),
  ('SEED-WHEAT-NIAW-3624', 'hi', 'गेहूं फुले अनुपम (एन.आय.ए.डब्लू. 3624)', 'गेहूं फुले अनुपम (एन.आय.ए.डब्लू. 3624) एक किस्म है। अवधि 105-110 दिन।'),
  ('SEED-WHEAT-NIAW-3624', 'mr', 'गहू फुले अनुपम (एन.आय.ए.डब्लू. 3624)', 'गहू फुले अनुपम (एन.आय.ए.डब्लू. 3624) हे एक वाण आहे. कालावधी 105-110 दिवस.'),
  ('SEED-WHEAT-NIAW-3624', 'pa', 'ਕਣਕ Phule Anupam (NIAW 3624)', 'ਕਣਕ Phule Anupam (NIAW 3624) ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 105-110 ਦਿਨ।'),
  ('SEED-WHEAT-NIAW-3624', 'gu', 'ઘઉં Phule Anupam (NIAW 3624)', 'ઘઉં Phule Anupam (NIAW 3624) એક જાત છે. સમયગાળો 105-110 દિવસ.'),
  ('SEED-WHEAT-NIAW-3624', 'ta', 'கோதுமை Phule Anupam (NIAW 3624)', 'கோதுமை Phule Anupam (NIAW 3624) ஒரு ரகம் ஆகும். காலம் 105-110 நாட்கள்.'),
  ('SEED-WHEAT-NIAW-3624', 'te', 'గోధుమ Phule Anupam (NIAW 3624)', 'గోధుమ Phule Anupam (NIAW 3624) ఒక రకం. కాలపరిమితి 105-110 రోజులు.'),
  ('SEED-WHEAT-NIAW-3624', 'kn', 'ಗೋಧಿ Phule Anupam (NIAW 3624)', 'ಗೋಧಿ Phule Anupam (NIAW 3624) ಒಂದು ತಳಿ. ಅವಧಿ 105-110 ದಿನಗಳು.'),
  ('SEED-WHEAT-NIAW-4028', 'en', 'Wheat Phule Anurag (NIAW 4028)', 'Wheat Phule Anurag (NIAW 4028) is a wheat variety. Duration 105-110 days.'),
  ('SEED-WHEAT-NIAW-4028', 'hi', 'गेहूं फुले अनुराग (एन.आय.ए.डब्लू. 4028)', 'गेहूं फुले अनुराग (एन.आय.ए.डब्लू. 4028) एक किस्म है। अवधि 105-110 दिन।'),
  ('SEED-WHEAT-NIAW-4028', 'mr', 'गहू फुले अनुराग (एन.आय.ए.डब्लू. 4028)', 'गहू फुले अनुराग (एन.आय.ए.डब्लू. 4028) हे एक वाण आहे. कालावधी 105-110 दिवस.'),
  ('SEED-WHEAT-NIAW-4028', 'pa', 'ਕਣਕ Phule Anurag (NIAW 4028)', 'ਕਣਕ Phule Anurag (NIAW 4028) ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 105-110 ਦਿਨ।'),
  ('SEED-WHEAT-NIAW-4028', 'gu', 'ઘઉં Phule Anurag (NIAW 4028)', 'ઘઉં Phule Anurag (NIAW 4028) એક જાત છે. સમયગાળો 105-110 દિવસ.'),
  ('SEED-WHEAT-NIAW-4028', 'ta', 'கோதுமை Phule Anurag (NIAW 4028)', 'கோதுமை Phule Anurag (NIAW 4028) ஒரு ரகம் ஆகும். காலம் 105-110 நாட்கள்.'),
  ('SEED-WHEAT-NIAW-4028', 'te', 'గోధుమ Phule Anurag (NIAW 4028)', 'గోధుమ Phule Anurag (NIAW 4028) ఒక రకం. కాలపరిమితి 105-110 రోజులు.'),
  ('SEED-WHEAT-NIAW-4028', 'kn', 'ಗೋಧಿ Phule Anurag (NIAW 4028)', 'ಗೋಧಿ Phule Anurag (NIAW 4028) ಒಂದು ತಳಿ. ಅವಧಿ 105-110 ದಿನಗಳು.'),
  ('SEED-WHEAT-NIAW-3170', 'en', 'Wheat Phule Satwik (NIAW 3170)', 'Wheat Phule Satwik (NIAW 3170) is a wheat variety. Duration 103-108 days.'),
  ('SEED-WHEAT-NIAW-3170', 'hi', 'गेहूं फुले सात्विक (एन.आय.ए.डब्लू. 3170)', 'गेहूं फुले सात्विक (एन.आय.ए.डब्लू. 3170) एक किस्म है। अवधि 103-108 दिन।'),
  ('SEED-WHEAT-NIAW-3170', 'mr', 'गहू फुले सात्विक (एन.आय.ए.डब्लू. 3170)', 'गहू फुले सात्विक (एन.आय.ए.डब्लू. 3170) हे एक वाण आहे. कालावधी 103-108 दिवस.'),
  ('SEED-WHEAT-NIAW-3170', 'pa', 'ਕਣਕ Phule Satwik (NIAW 3170)', 'ਕਣਕ Phule Satwik (NIAW 3170) ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 103-108 ਦਿਨ।'),
  ('SEED-WHEAT-NIAW-3170', 'gu', 'ઘઉં Phule Satwik (NIAW 3170)', 'ઘઉં Phule Satwik (NIAW 3170) એક જાત છે. સમયગાળો 103-108 દિવસ.'),
  ('SEED-WHEAT-NIAW-3170', 'ta', 'கோதுமை Phule Satwik (NIAW 3170)', 'கோதுமை Phule Satwik (NIAW 3170) ஒரு ரகம் ஆகும். காலம் 103-108 நாட்கள்.'),
  ('SEED-WHEAT-NIAW-3170', 'te', 'గోధుమ Phule Satwik (NIAW 3170)', 'గోధుమ Phule Satwik (NIAW 3170) ఒక రకం. కాలపరిమితి 103-108 రోజులు.'),
  ('SEED-WHEAT-NIAW-3170', 'kn', 'ಗೋಧಿ Phule Satwik (NIAW 3170)', 'ಗೋಧಿ Phule Satwik (NIAW 3170) ಒಂದು ತಳಿ. ಅವಧಿ 103-108 ದಿನಗಳು.'),
  ('SEED-WHEAT-NIAW-1415', 'en', 'Wheat Netravati (NIAW 1415)', 'Wheat Netravati (NIAW 1415) is a wheat variety. Duration 110-120 days.'),
  ('SEED-WHEAT-NIAW-1415', 'hi', 'गेहूं नेत्रावती (एन.आय.ए.डब्लू. 1415)', 'गेहूं नेत्रावती (एन.आय.ए.डब्लू. 1415) एक किस्म है। अवधि 110-120 दिन।'),
  ('SEED-WHEAT-NIAW-1415', 'mr', 'गहू नेत्रावती (एन.आय.ए.डब्लू. 1415)', 'गहू नेत्रावती (एन.आय.ए.डब्लू. 1415) हे एक वाण आहे. कालावधी 110-120 दिवस.'),
  ('SEED-WHEAT-NIAW-1415', 'pa', 'ਕਣਕ Netravati (NIAW 1415)', 'ਕਣਕ Netravati (NIAW 1415) ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 110-120 ਦਿਨ।'),
  ('SEED-WHEAT-NIAW-1415', 'gu', 'ઘઉં Netravati (NIAW 1415)', 'ઘઉં Netravati (NIAW 1415) એક જાત છે. સમયગાળો 110-120 દિવસ.'),
  ('SEED-WHEAT-NIAW-1415', 'ta', 'கோதுமை Netravati (NIAW 1415)', 'கோதுமை Netravati (NIAW 1415) ஒரு ரகம் ஆகும். காலம் 110-120 நாட்கள்.'),
  ('SEED-WHEAT-NIAW-1415', 'te', 'గోధుమ Netravati (NIAW 1415)', 'గోధుమ Netravati (NIAW 1415) ఒక రకం. కాలపరిమితి 110-120 రోజులు.'),
  ('SEED-WHEAT-NIAW-1415', 'kn', 'ಗೋಧಿ Netravati (NIAW 1415)', 'ಗೋಧಿ Netravati (NIAW 1415) ಒಂದು ತಳಿ. ಅವಧಿ 110-120 ದಿನಗಳು.'),
  ('SEED-WHEAT-MACS-6222', 'en', 'Wheat MACS 6222', 'Wheat MACS 6222 is a wheat variety. Duration 105-110 days.'),
  ('SEED-WHEAT-MACS-6222', 'hi', 'गेहूं एम.ए.सी.एस. 6222', 'गेहूं एम.ए.सी.एस. 6222 एक किस्म है। अवधि 105-110 दिन।'),
  ('SEED-WHEAT-MACS-6222', 'mr', 'गहू एम.ए.सी.एस. 6222', 'गहू एम.ए.सी.एस. 6222 हे एक वाण आहे. कालावधी 105-110 दिवस.'),
  ('SEED-WHEAT-MACS-6222', 'pa', 'ਕਣਕ MACS 6222', 'ਕਣਕ MACS 6222 ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 105-110 ਦਿਨ।'),
  ('SEED-WHEAT-MACS-6222', 'gu', 'ઘઉં MACS 6222', 'ઘઉં MACS 6222 એક જાત છે. સમયગાળો 105-110 દિવસ.'),
  ('SEED-WHEAT-MACS-6222', 'ta', 'கோதுமை MACS 6222', 'கோதுமை MACS 6222 ஒரு ரகம் ஆகும். காலம் 105-110 நாட்கள்.'),
  ('SEED-WHEAT-MACS-6222', 'te', 'గోధుమ MACS 6222', 'గోధుమ MACS 6222 ఒక రకం. కాలపరిమితి 105-110 రోజులు.'),
  ('SEED-WHEAT-MACS-6222', 'kn', 'ಗೋಧಿ MACS 6222', 'ಗೋಧಿ MACS 6222 ಒಂದು ತಳಿ. ಅವಧಿ 105-110 ದಿನಗಳು.'),
  ('SEED-WHEAT-AKAW-4210-6', 'en', 'Wheat PDKV Sardar (AKAW 4210-6)', 'Wheat PDKV Sardar (AKAW 4210-6) is a wheat variety. Duration 105-110 days.'),
  ('SEED-WHEAT-AKAW-4210-6', 'hi', 'गेहूं पीडीकेव्ही-सरदार (ए.के.ए.डब्लू.-4210-6)', 'गेहूं पीडीकेव्ही-सरदार (ए.के.ए.डब्लू.-4210-6) एक किस्म है। अवधि 105-110 दिन।'),
  ('SEED-WHEAT-AKAW-4210-6', 'mr', 'गहू पीडीकेव्ही-सरदार (ए.के.ए.डब्लू.-4210-6)', 'गहू पीडीकेव्ही-सरदार (ए.के.ए.डब्लू.-4210-6) हे एक वाण आहे. कालावधी 105-110 दिवस.'),
  ('SEED-WHEAT-AKAW-4210-6', 'pa', 'ਕਣਕ PDKV Sardar (AKAW 4210-6)', 'ਕਣਕ PDKV Sardar (AKAW 4210-6) ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 105-110 ਦਿਨ।'),
  ('SEED-WHEAT-AKAW-4210-6', 'gu', 'ઘઉં PDKV Sardar (AKAW 4210-6)', 'ઘઉં PDKV Sardar (AKAW 4210-6) એક જાત છે. સમયગાળો 105-110 દિવસ.'),
  ('SEED-WHEAT-AKAW-4210-6', 'ta', 'கோதுமை PDKV Sardar (AKAW 4210-6)', 'கோதுமை PDKV Sardar (AKAW 4210-6) ஒரு ரகம் ஆகும். காலம் 105-110 நாட்கள்.'),
  ('SEED-WHEAT-AKAW-4210-6', 'te', 'గోధుమ PDKV Sardar (AKAW 4210-6)', 'గోధుమ PDKV Sardar (AKAW 4210-6) ఒక రకం. కాలపరిమితి 105-110 రోజులు.'),
  ('SEED-WHEAT-AKAW-4210-6', 'kn', 'ಗೋಧಿ PDKV Sardar (AKAW 4210-6)', 'ಗೋಧಿ PDKV Sardar (AKAW 4210-6) ಒಂದು ತಳಿ. ಅವಧಿ 105-110 ದಿನಗಳು.'),
  ('SEED-WHEAT-NIDW-1149', 'en', 'Wheat NIDW 1149', 'Wheat NIDW 1149 is a wheat variety. Duration 110-115 days.'),
  ('SEED-WHEAT-NIDW-1149', 'hi', 'गेहूं एन आय डी डब्ल्यू 1149', 'गेहूं एन आय डी डब्ल्यू 1149 एक किस्म है। अवधि 110-115 दिन।'),
  ('SEED-WHEAT-NIDW-1149', 'mr', 'गहू एन आय डी डब्ल्यू 1149', 'गहू एन आय डी डब्ल्यू 1149 हे एक वाण आहे. कालावधी 110-115 दिवस.'),
  ('SEED-WHEAT-NIDW-1149', 'pa', 'ਕਣਕ NIDW 1149', 'ਕਣਕ NIDW 1149 ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 110-115 ਦਿਨ।'),
  ('SEED-WHEAT-NIDW-1149', 'gu', 'ઘઉં NIDW 1149', 'ઘઉં NIDW 1149 એક જાત છે. સમયગાળો 110-115 દિવસ.'),
  ('SEED-WHEAT-NIDW-1149', 'ta', 'கோதுமை NIDW 1149', 'கோதுமை NIDW 1149 ஒரு ரகம் ஆகும். காலம் 110-115 நாட்கள்.'),
  ('SEED-WHEAT-NIDW-1149', 'te', 'గోధుమ NIDW 1149', 'గోధుమ NIDW 1149 ఒక రకం. కాలపరిమితి 110-115 రోజులు.'),
  ('SEED-WHEAT-NIDW-1149', 'kn', 'ಗೋಧಿ NIDW 1149', 'ಗೋಧಿ NIDW 1149 ಒಂದು ತಳಿ. ಅವಧಿ 110-115 ದಿನಗಳು.'),
  ('SEED-WHEAT-MACS-4100', 'en', 'Wheat MACS Jejuri (MACS 4100)', 'Wheat MACS Jejuri (MACS 4100) is a wheat variety. Duration 102-105 days.'),
  ('SEED-WHEAT-MACS-4100', 'hi', 'गेहूं एम.ए.सी.एस. जेजुरी (एम.ए.सी.एस. 4100)', 'गेहूं एम.ए.सी.एस. जेजुरी (एम.ए.सी.एस. 4100) एक किस्म है। अवधि 102-105 दिन।'),
  ('SEED-WHEAT-MACS-4100', 'mr', 'गहू एम.ए.सी.एस. जेजुरी (एम.ए.सी.एस. 4100)', 'गहू एम.ए.सी.एस. जेजुरी (एम.ए.सी.एस. 4100) हे एक वाण आहे. कालावधी 102-105 दिवस.'),
  ('SEED-WHEAT-MACS-4100', 'pa', 'ਕਣਕ MACS Jejuri (MACS 4100)', 'ਕਣਕ MACS Jejuri (MACS 4100) ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 102-105 ਦਿਨ।'),
  ('SEED-WHEAT-MACS-4100', 'gu', 'ઘઉં MACS Jejuri (MACS 4100)', 'ઘઉં MACS Jejuri (MACS 4100) એક જાત છે. સમયગાળો 102-105 દિવસ.'),
  ('SEED-WHEAT-MACS-4100', 'ta', 'கோதுமை MACS Jejuri (MACS 4100)', 'கோதுமை MACS Jejuri (MACS 4100) ஒரு ரகம் ஆகும். காலம் 102-105 நாட்கள்.'),
  ('SEED-WHEAT-MACS-4100', 'te', 'గోధుమ MACS Jejuri (MACS 4100)', 'గోధుమ MACS Jejuri (MACS 4100) ఒక రకం. కాలపరిమితి 102-105 రోజులు.'),
  ('SEED-WHEAT-MACS-4100', 'kn', 'ಗೋಧಿ MACS Jejuri (MACS 4100)', 'ಗೋಧಿ MACS Jejuri (MACS 4100) ಒಂದು ತಳಿ. ಅವಧಿ 102-105 ದಿನಗಳು.'),
  ('SEED-WHEAT-MACS-2971', 'en', 'Wheat MACS 2971', 'Wheat MACS 2971 is a wheat variety. Duration 110-115 days.'),
  ('SEED-WHEAT-MACS-2971', 'hi', 'गेहूं एम.ए.सी.एस. 2971', 'गेहूं एम.ए.सी.एस. 2971 एक किस्म है। अवधि 110-115 दिन।'),
  ('SEED-WHEAT-MACS-2971', 'mr', 'गहू एम.ए.सी.एस. 2971', 'गहू एम.ए.सी.एस. 2971 हे एक वाण आहे. कालावधी 110-115 दिवस.'),
  ('SEED-WHEAT-MACS-2971', 'pa', 'ਕਣਕ MACS 2971', 'ਕਣਕ MACS 2971 ਇੱਕ ਕਿਸਮ ਹੈ। ਮਿਆਦ 110-115 ਦਿਨ।'),
  ('SEED-WHEAT-MACS-2971', 'gu', 'ઘઉં MACS 2971', 'ઘઉં MACS 2971 એક જાત છે. સમયગાળો 110-115 દિવસ.'),
  ('SEED-WHEAT-MACS-2971', 'ta', 'கோதுமை MACS 2971', 'கோதுமை MACS 2971 ஒரு ரகம் ஆகும். காலம் 110-115 நாட்கள்.'),
  ('SEED-WHEAT-MACS-2971', 'te', 'గోధుమ MACS 2971', 'గోధుమ MACS 2971 ఒక రకం. కాలపరిమితి 110-115 రోజులు.'),
  ('SEED-WHEAT-MACS-2971', 'kn', 'ಗೋಧಿ MACS 2971', 'ಗೋಧಿ MACS 2971 ಒಂದು ತಳಿ. ಅವಧಿ 110-115 ದಿನಗಳು.')
  ) AS x(sku, lang, display_name, short_description)
  JOIN public.master_products mp ON mp.sku = x.sku
ON CONFLICT (variety_id, language_code) DO NOTHING;
