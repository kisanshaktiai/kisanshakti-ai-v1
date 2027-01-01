-- Base reference photos from the web: wheat and sugarcane, first set (28 photos).
--
-- RUN AFTER 20261231230000_reference_photo_tables.sql and 20270101090000_reference_photo_web_columns.sql.
--
-- WHERE THEY COME FROM
--   Wikimedia Commons, found by searching the scientific name of each pest and disease.
--   Only files with a licence that allows reuse in an app were taken: public domain, CC0, CC BY
--   and CC BY-SA. The licence and the credit line of each file are stored on its row.
--
-- IMPORTANT: NOT YET CHECKED BY EYE
--   These photos were chosen by their title and licence. Nobody has looked at the pictures yet.
--   So every row is added as review_status = PENDING and expert_approved = false, with no
--   storage_path. No farmer sees any of them until an agronomist opens the photo
--   (source_page_url), confirms it, and the file is copied into the reference-photos bucket.
--   Each row is tied to a cause only. The agronomist sets the sign (observation_code), the growth
--   stages and the caption at approval. review_note says what to check.
--
-- THE CREDIT LINE
--   CC BY and CC BY-SA require the author to be credited. attribution_text holds that credit as
--   Wikimedia Commons gives it. It is used only under the photo.
--
-- Safe to run twice. Nothing is changed or deleted. Ends with a read-only check.

BEGIN;

INSERT INTO public.symptom_reference_photo
  (photo_code, crop_code, hypothesis_id, shot_role, plant_part, source_image_url, source_page_url,
   licence_code, licence_url, attribution_text, review_note, image_width_px, image_height_px,
   credit_text, permission_status, review_status, expert_approved)
SELECT v.photo_code, v.crop_code, v.hypothesis_id, v.shot_role, v.plant_part, v.source_image_url, v.source_page_url,
       v.licence_code, v.licence_url, v.attribution_text, v.review_note, v.w, v.h,
       'Wikimedia Commons', 'OPEN_LICENCE', 'PENDING', false
FROM (VALUES
  ('wheat_yellow_rust_commons_01', 'wheat', 'WH_YELLOW_RUST', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Stripe_rust_on_wheat.jpg', 'https://commons.wikimedia.org/wiki/File:Stripe_rust_on_wheat.jpg', 'Public domain', NULL, 'Wikimedia Commons, Public domain', NULL, 640, 480),
  ('wheat_brown_rust_commons_01', 'wheat', 'WH_BROWN_RUST', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Wheat_leaf_rust_on_wheat.jpg', 'https://commons.wikimedia.org/wiki/File:Wheat_leaf_rust_on_wheat.jpg', 'Public domain', NULL, 'Wikimedia Commons, Public domain', NULL, 640, 426),
  ('wheat_brown_rust_commons_02', 'wheat', 'WH_BROWN_RUST', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Puccinia_triticina_(08).jpg', 'https://commons.wikimedia.org/wiki/File:Puccinia_triticina_(08).jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'bjoerns, via Wikimedia Commons, CC BY-SA 4.0', 'Title gives the fungus only. Confirm the plant is wheat.', 2048, 1365),
  ('wheat_brown_rust_commons_03', 'wheat', 'WH_BROWN_RUST', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Bruine_roest_op_tarwe_(Puccinia_recondita_f.sp._tritici_on_Triticum_aestivum).jpg', 'https://commons.wikimedia.org/wiki/File:Bruine_roest_op_tarwe_(Puccinia_recondita_f.sp._tritici_on_Triticum_aestivum).jpg', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'Rasbak, via Wikimedia Commons, CC BY-SA 3.0', NULL, 2270, 805),
  ('wheat_black_rust_commons_01', 'wheat', 'WH_BLACK_RUST', 'close_up', 'stem', 'https://commons.wikimedia.org/wiki/Special:FilePath/Stem_rust_close_up.jpg', 'https://commons.wikimedia.org/wiki/File:Stem_rust_close_up.jpg', 'Public domain', NULL, 'Wikimedia Commons, Public domain', 'Title does not name the crop. Confirm the plant is wheat.', 2700, 1795),
  ('wheat_hill_bunt_commons_01', 'wheat', 'WH_HILL_BUNT', 'close_up', 'grain', 'https://commons.wikimedia.org/wiki/Special:FilePath/Tilletia_caries_(DC.)_Tul._%26_C._Tul_symptoms_of_grain_destruction.JPG', 'https://commons.wikimedia.org/wiki/File:Tilletia_caries_(DC.)_Tul._%26_C._Tul_symptoms_of_grain_destruction.JPG', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'Agronom, via Wikimedia Commons, CC BY-SA 3.0', NULL, 2128, 2832),
  ('wheat_hill_bunt_commons_02', 'wheat', 'WH_HILL_BUNT', 'close_up', 'ear', 'https://commons.wikimedia.org/wiki/Special:FilePath/Tilletia_caries_(DC.)_Tul._%26_C._Tul..JPG', 'https://commons.wikimedia.org/wiki/File:Tilletia_caries_(DC.)_Tul._%26_C._Tul..JPG', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'Agronom, via Wikimedia Commons, CC BY-SA 3.0', NULL, 2832, 2128),
  ('wheat_powdery_mildew_commons_01', 'wheat', 'WH_POWDERY_MILDEW', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Blumeria_graminis_on_winter_wheat.JPG', 'https://commons.wikimedia.org/wiki/File:Blumeria_graminis_on_winter_wheat.JPG', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Agronom, via Wikimedia Commons, CC BY-SA 4.0', NULL, 2832, 2128),
  ('wheat_aphid_commons_01', 'wheat', 'WH_APHID', 'pest_itself', 'ear', 'https://commons.wikimedia.org/wiki/Special:FilePath/Sitobio_avenae.JPG', 'https://commons.wikimedia.org/wiki/File:Sitobio_avenae.JPG', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'Bildoj, via Wikimedia Commons, CC BY-SA 3.0', NULL, 1917, 2736),
  ('wheat_armyworm_commons_01', 'wheat', 'WH_ARMYWORM', 'pest_itself', NULL, 'https://commons.wikimedia.org/wiki/Special:FilePath/Mythimna_separata_48937238.jpg', 'https://commons.wikimedia.org/wiki/File:Mythimna_separata_48937238.jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Rohit, via Wikimedia Commons, CC BY-SA 4.0', 'Check whether the photo shows the moth or the caterpillar.', 1800, 1200),
  ('wheat_helicoverpa_commons_01', 'wheat', 'WH_HELICOVERPA', 'pest_itself', NULL, 'https://commons.wikimedia.org/wiki/Special:FilePath/Helicoverpa_armigera_larva.jpg', 'https://commons.wikimedia.org/wiki/File:Helicoverpa_armigera_larva.jpg', 'CC BY 3.0 us', 'https://creativecommons.org/licenses/by/3.0/us/', 'Gyorgy Csoka, Hungary Forest Research Institute, Bugwood.org, via Wikimedia Commons, CC BY 3.0 us', 'The host plant in the photo may not be wheat. It shows the caterpillar.', 3071, 2047),
  ('wheat_helicoverpa_commons_02', 'wheat', 'WH_HELICOVERPA', 'pest_itself', NULL, 'https://commons.wikimedia.org/wiki/Special:FilePath/CSIRO_ScienceImage_7410_A_larva_of_Helicoverpa_armigera_the_worlds_worst_insect_pest.jpg', 'https://commons.wikimedia.org/wiki/File:CSIRO_ScienceImage_7410_A_larva_of_Helicoverpa_armigera_the_worlds_worst_insect_pest.jpg', 'CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/', 'David McClenaghan, CSIRO, via Wikimedia Commons, CC BY 3.0', 'The host plant in the photo may not be wheat. It shows the caterpillar.', 2048, 1536),
  ('wheat_termite_commons_01', 'wheat', 'WH_TERMITE', 'pest_itself', NULL, 'https://commons.wikimedia.org/wiki/Special:FilePath/Odontotermes_obesus_Termites_Isoptera_(1)_03.jpg', 'https://commons.wikimedia.org/wiki/File:Odontotermes_obesus_Termites_Isoptera_(1)_03.jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Nikhil More, via Wikimedia Commons, CC BY-SA 4.0', 'Shows the insect, not the crop damage.', 3456, 2304),
  ('wheat_lodging_commons_01', 'wheat', 'WH_LODGING', 'field_view', 'whole_plant', 'https://commons.wikimedia.org/wiki/Special:FilePath/Lodged_wheat.jpg', 'https://commons.wikimedia.org/wiki/File:Lodged_wheat.jpg', 'CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0/', 'Scriniary, via Wikimedia Commons, CC BY-SA 2.0', NULL, 640, 480),
  ('wheat_lodging_commons_02', 'wheat', 'WH_LODGING', 'field_view', 'whole_plant', 'https://commons.wikimedia.org/wiki/Special:FilePath/Wheat_suffering_from_lodging_-_geograph.org.uk_-_5662632.jpg', 'https://commons.wikimedia.org/wiki/File:Wheat_suffering_from_lodging_-_geograph.org.uk_-_5662632.jpg', 'CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0/', 'Robin Webster, via Wikimedia Commons, CC BY-SA 2.0', NULL, 640, 480),
  ('wheat_lodging_commons_03', 'wheat', 'WH_LODGING', 'field_view', 'whole_plant', 'https://commons.wikimedia.org/wiki/Special:FilePath/Wheat_crop_after_heavy_rain_%26_wind.jpg', 'https://commons.wikimedia.org/wiki/File:Wheat_crop_after_heavy_rain_%26_wind.jpg', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'Azizkhan327, via Wikimedia Commons, CC BY-SA 3.0', NULL, 720, 540),
  ('sugarcane_smut_commons_01', 'sugarcane', 'SC_SMUT', 'close_up', 'whole_plant', 'https://commons.wikimedia.org/wiki/Special:FilePath/Sugar_cane_smut.jpg', 'https://commons.wikimedia.org/wiki/File:Sugar_cane_smut.jpg', 'CC BY 3.0 us', 'https://creativecommons.org/licenses/by/3.0/us/', 'William M. Brown Jr., Bugwood, via Wikimedia Commons, CC BY 3.0 us', NULL, 2014, 3071),
  ('sugarcane_smut_commons_02', 'sugarcane', 'SC_SMUT', 'close_up', 'whole_plant', 'https://commons.wikimedia.org/wiki/Special:FilePath/Ustilago_scitaminea_on_Saccharum_officinarum.jpg', 'https://commons.wikimedia.org/wiki/File:Ustilago_scitaminea_on_Saccharum_officinarum.jpg', 'CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/', 'Roger Shivas (Department of Employment, Economic Development and Innovation -DEEDI), via Wikimedia Commons, CC BY 3.0', NULL, 720, 540),
  ('sugarcane_grassy_shoot_commons_01', 'sugarcane', 'SC_GRASSY_SHOOT', 'whole_plant', 'whole_plant', 'https://commons.wikimedia.org/wiki/Special:FilePath/Amit_Yadav_SCGS_040620093043.jpg', 'https://commons.wikimedia.org/wiki/File:Amit_Yadav_SCGS_040620093043.jpg', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'Amityadav8, via Wikimedia Commons, CC BY-SA 3.0', 'Title says SCGS (sugarcane grassy shoot). Confirm the picture.', 1600, 1200),
  ('sugarcane_grassy_shoot_commons_02', 'sugarcane', 'SC_GRASSY_SHOOT', 'whole_plant', 'whole_plant', 'https://commons.wikimedia.org/wiki/Special:FilePath/Amit_Yadav_SCGS_00234.JPG', 'https://commons.wikimedia.org/wiki/File:Amit_Yadav_SCGS_00234.JPG', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'Amityadav8 (talk) (Uploads), via Wikimedia Commons, CC BY-SA 3.0', 'Title says SCGS (sugarcane grassy shoot). Confirm the picture.', 2076, 2557),
  ('sugarcane_mosaic_commons_01', 'sugarcane', 'SC_MOSAIC', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Sugarcane_mosaic_virus.jpg', 'https://commons.wikimedia.org/wiki/File:Sugarcane_mosaic_virus.jpg', 'CC BY 3.0 us', 'https://creativecommons.org/licenses/by/3.0/us/', 'Jeffrey W. Lotz, Florida Department of Agriculture and Consumer Services, Bugwood.org, via Wikimedia Commons, CC BY 3.0 us', 'The virus also attacks maize. Confirm the leaf is sugarcane.', 3071, 2042),
  ('sugarcane_leaf_scald_commons_01', 'sugarcane', 'SC_LEAF_SCALD', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Sugarcane_Leaf_scald_(Pathogen_Xanthomomas_albilineans,_a_bacterium)_(12209805035).jpg', 'https://commons.wikimedia.org/wiki/File:Sugarcane_Leaf_scald_(Pathogen_Xanthomomas_albilineans,_a_bacterium)_(12209805035).jpg', 'CC0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'Wikimedia Commons, CC0', NULL, 790, 1165),
  ('sugarcane_eye_spot_commons_01', 'sugarcane', 'SC_EYE_SPOT', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Sugarcane-_Eyespot_(Pathogen-_Bipolaris_sacchari).jpg', 'https://commons.wikimedia.org/wiki/File:Sugarcane-_Eyespot_(Pathogen-_Bipolaris_sacchari).jpg', 'CC0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'Wikimedia Commons, CC0', NULL, 1188, 764),
  ('sugarcane_ring_spot_commons_01', 'sugarcane', 'SC_RING_SPOT', 'close_up', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Ring_Spot_in_Saccharum_officinarum.webp', 'https://commons.wikimedia.org/wiki/File:Ring_Spot_in_Saccharum_officinarum.webp', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'Dr. Ramaraj Muthu Gopi, via Wikimedia Commons, CC BY-SA 3.0', NULL, 1498, 2440),
  ('sugarcane_woolly_aphid_commons_01', 'sugarcane', 'SC_WOOLLY_APHID', 'pest_itself', 'leaf', 'https://commons.wikimedia.org/wiki/Special:FilePath/Ceratovacuna_lanigera_-_%E7%8E%8B%E6%B2%90_-_716386542.jpeg', 'https://commons.wikimedia.org/wiki/File:Ceratovacuna_lanigera_-_%E7%8E%8B%E6%B2%90_-_716386542.jpeg', 'CC0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'Wikimedia Commons, CC0', 'Confirm the plant is sugarcane.', 1536, 2048),
  ('sugarcane_termites_commons_01', 'sugarcane', 'SC_TERMITES', 'pest_itself', NULL, 'https://commons.wikimedia.org/wiki/Special:FilePath/Odontotermes_obesus_Termites_Isoptera_(1)_03.jpg', 'https://commons.wikimedia.org/wiki/File:Odontotermes_obesus_Termites_Isoptera_(1)_03.jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Nikhil More, via Wikimedia Commons, CC BY-SA 4.0', 'Shows the insect, not the crop damage.', 3456, 2304),
  ('sugarcane_fall_armyworm_commons_01', 'sugarcane', 'SC_FALL_ARMYWORM', 'pest_itself', NULL, 'https://commons.wikimedia.org/wiki/Special:FilePath/Spodoptera_frugiperda_(200211-0809).jpg', 'https://commons.wikimedia.org/wiki/File:Spodoptera_frugiperda_(200211-0809).jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Wee Hong, via Wikimedia Commons, CC BY-SA 4.0', 'Photo is likely taken on maize. It shows the caterpillar.', 2280, 1710),
  ('sugarcane_rat_commons_01', 'sugarcane', 'SC_RAT', 'pest_itself', NULL, 'https://commons.wikimedia.org/wiki/Special:FilePath/Lesser_Bandicoot-Rat.jpg', 'https://commons.wikimedia.org/wiki/File:Lesser_Bandicoot-Rat.jpg', 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/', 'Mike Prince from Bangalore, India Uploaded by Vinayaraj, via Wikimedia Commons, CC BY 2.0', NULL, 2048, 1536)
) AS v(photo_code, crop_code, hypothesis_id, shot_role, plant_part, source_image_url, source_page_url,
       licence_code, licence_url, attribution_text, review_note, w, h)
WHERE EXISTS (SELECT 1 FROM public.hypothesis_master m WHERE m.hypothesis_id = v.hypothesis_id)
ON CONFLICT (photo_code) DO NOTHING;

COMMIT;

-- READ-ONLY CHECK. Expected: row 1 shows OK, row 2 shows OK, row 3 lists what is still to review.
SELECT * FROM (
  SELECT 1 AS n, 'web photo rows added' AS what,
         CASE WHEN count(*) = 28 THEN 'OK (28)' ELSE 'ONLY ' || count(*) || ' of 28' END AS status
  FROM public.symptom_reference_photo WHERE photo_code LIKE '%\_commons\_%'
  UNION ALL
  SELECT 2, 'web photos shown to farmers before review (must be 0)',
         CASE WHEN count(*) = 0 THEN 'OK' ELSE 'WRONG: ' || count(*) END
  FROM public.symptom_reference_photo
  WHERE photo_code LIKE '%\_commons\_%' AND is_farmer_servable AND NOT expert_approved
  UNION ALL
  SELECT 3, 'photos waiting for the agronomist', count(*)::text
  FROM public.symptom_reference_photo WHERE review_status = 'PENDING'
) t ORDER BY n;
