-- ═══════════════════════════════════════════════════════════════════════════
-- PRECHECK for 20261130120000_crop_plant_form.sql — READ-ONLY, run by hand
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Every row should show ok = true before the migration is applied.
-- ═══════════════════════════════════════════════════════════════════════════

select 'no crop has plant_form yet' as check_name,
       (select count(*) = 0 from public.crops where metadata ? 'plant_form') as ok
union all
select 'all 108 crop values in the migration exist exactly once',
       (select count(*) = 108 and count(distinct value) = 108 from public.crops where value in ('sugarcane', 'rice', 'wheat', 'barley', 'ragi', 'barnyard_millet', 'foxtail_millet', 'kodo_millet', 'little_millet', 'proso_millet', 'small_millets', 'maize', 'jowar', 'bajra', 'sunflower', 'jute', 'mesta', 'tobacco', 'okra', 'sesame', 'linseed', 'niger', 'mustard', 'banana', 'papaya', 'cotton', 'soybean', 'groundnut', 'castor', 'safflower', 'black_gram', 'chickpea', 'cowpea', 'field_pea', 'green_gram', 'horse_gram', 'kidney_bean', 'lentil', 'moth_bean', 'pigeon_pea', 'brinjal', 'capsicum', 'chilli', 'tomato', 'potato', 'cluster_beans_veg', 'french_beans', 'peas', 'fenugreek', 'coriander_veg', 'karonda', 'phalsa', 'onion', 'garlic', 'beetroot', 'carrot', 'radish', 'cabbage', 'cauliflower', 'lettuce', 'spinach', 'pineapple', 'strawberry', 'ash_gourd', 'bitter_gourd', 'bottle_gourd', 'cucumber', 'ivy_gourd', 'pointed_gourd', 'pumpkin', 'ridge_gourd', 'snake_gourd', 'tinda', 'muskmelon', 'watermelon', 'grapes', 'kiwi', 'passion_fruit', 'amla', 'apple', 'apricot', 'avocado', 'bael', 'ber', 'breadfruit', 'cherry', 'custard_apple', 'durian', 'fig', 'guava', 'jackfruit', 'jamun', 'kokum_fruit', 'lemon', 'litchi', 'mango', 'mangosteen', 'orange', 'peach', 'pear', 'plum', 'pomegranate', 'rambutan', 'sapota', 'sweet_lime', 'wood_apple', 'drumstick', 'mulberry'))
union all
select 'crops.metadata is jsonb',
       (select data_type = 'jsonb' from information_schema.columns
         where table_schema = 'public' and table_name = 'crops' and column_name = 'metadata');
