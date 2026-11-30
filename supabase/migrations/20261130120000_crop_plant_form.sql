-- ═══════════════════════════════════════════════════════════════════════════
-- 20261130120000_crop_plant_form.sql
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- STATUS: APPLIED to the shared database on 2026-11-30 after the product
-- owner's approval. 108 rows updated. Verified after: 108 active crops carry
-- plant_form with their other metadata keys kept, dragon_fruit has none, and
-- crop_code_registry still shows sugarcane active.
--
-- What it does: writes one key, plant_form, into crops.metadata for 108 of
-- the 109 active crops. The key says how that kind of plant is BUILT, so the
-- Crop growth page can draw it (src/components/crop-growth/CropStage3D.tsx):
--   upright_single   one upright stem with leaves along it
--   clump_grass      a clump of thin shoots from the base
--   tall_cane        a clump of tall canes with bare jointed stems
--   bushy_broadleaf  a low branching bush with broad leaves
--   rosette          leaves rising from the ground, no visible stem
--   trailing_vine    shoots running along the ground
--   tree             a woody trunk with a branching crown
-- It is a drawing instruction only. It is not agronomy, and no rule, schedule,
-- stage or advice reads it.
--
-- What changes for code that already runs:
--   * Crop growth page: these crops are drawn in their own form instead of
--     the default single stem. Nothing else in the app reads the key.
--   * crops.metadata keeps every key it already has (duration_days,
--     scientific_name, season). No column, policy, function or trigger changes.
--   * The crops trigger trg_sync_crop_registry runs on each updated row; it
--     only re-writes that crop's is_active in crop_code_registry to the value
--     it already has.
--
-- Safe to run again: a crop that already has plant_form is left as it is.
--
-- For the agronomist to check before approving (my nearest fit, not exact):
--   * grapes, kiwi, passion_fruit are set to trailing_vine, but in the field
--     they are trained on a trellis.
--   * banana and papaya are set to upright_single (one unbranched stem).
--   * cowpea, moth_bean, field_pea, peas are set to bushy_broadleaf though
--     many types trail or climb.
--   * dragon_fruit is left without a form (a climbing cactus fits none of
--     the seven); it is drawn in the default form.
--
-- Rollback (removes only this key, on only these crops):
--   update public.crops set metadata = metadata - 'plant_form'
--    where value in (<the crop values listed below>);
-- ═══════════════════════════════════════════════════════════════════════════

update public.crops c
   set metadata   = coalesce(c.metadata, '{}'::jsonb) || jsonb_build_object('plant_form', v.plant_form),
       updated_at = now()
  from (values
    ('sugarcane', 'tall_cane'),
    ('rice', 'clump_grass'),
    ('wheat', 'clump_grass'),
    ('barley', 'clump_grass'),
    ('ragi', 'clump_grass'),
    ('barnyard_millet', 'clump_grass'),
    ('foxtail_millet', 'clump_grass'),
    ('kodo_millet', 'clump_grass'),
    ('little_millet', 'clump_grass'),
    ('proso_millet', 'clump_grass'),
    ('small_millets', 'clump_grass'),
    ('maize', 'upright_single'),
    ('jowar', 'upright_single'),
    ('bajra', 'upright_single'),
    ('sunflower', 'upright_single'),
    ('jute', 'upright_single'),
    ('mesta', 'upright_single'),
    ('tobacco', 'upright_single'),
    ('okra', 'upright_single'),
    ('sesame', 'upright_single'),
    ('linseed', 'upright_single'),
    ('niger', 'upright_single'),
    ('mustard', 'upright_single'),
    ('banana', 'upright_single'),
    ('papaya', 'upright_single'),
    ('cotton', 'bushy_broadleaf'),
    ('soybean', 'bushy_broadleaf'),
    ('groundnut', 'bushy_broadleaf'),
    ('castor', 'bushy_broadleaf'),
    ('safflower', 'bushy_broadleaf'),
    ('black_gram', 'bushy_broadleaf'),
    ('chickpea', 'bushy_broadleaf'),
    ('cowpea', 'bushy_broadleaf'),
    ('field_pea', 'bushy_broadleaf'),
    ('green_gram', 'bushy_broadleaf'),
    ('horse_gram', 'bushy_broadleaf'),
    ('kidney_bean', 'bushy_broadleaf'),
    ('lentil', 'bushy_broadleaf'),
    ('moth_bean', 'bushy_broadleaf'),
    ('pigeon_pea', 'bushy_broadleaf'),
    ('brinjal', 'bushy_broadleaf'),
    ('capsicum', 'bushy_broadleaf'),
    ('chilli', 'bushy_broadleaf'),
    ('tomato', 'bushy_broadleaf'),
    ('potato', 'bushy_broadleaf'),
    ('cluster_beans_veg', 'bushy_broadleaf'),
    ('french_beans', 'bushy_broadleaf'),
    ('peas', 'bushy_broadleaf'),
    ('fenugreek', 'bushy_broadleaf'),
    ('coriander_veg', 'bushy_broadleaf'),
    ('karonda', 'bushy_broadleaf'),
    ('phalsa', 'bushy_broadleaf'),
    ('onion', 'rosette'),
    ('garlic', 'rosette'),
    ('beetroot', 'rosette'),
    ('carrot', 'rosette'),
    ('radish', 'rosette'),
    ('cabbage', 'rosette'),
    ('cauliflower', 'rosette'),
    ('lettuce', 'rosette'),
    ('spinach', 'rosette'),
    ('pineapple', 'rosette'),
    ('strawberry', 'rosette'),
    ('ash_gourd', 'trailing_vine'),
    ('bitter_gourd', 'trailing_vine'),
    ('bottle_gourd', 'trailing_vine'),
    ('cucumber', 'trailing_vine'),
    ('ivy_gourd', 'trailing_vine'),
    ('pointed_gourd', 'trailing_vine'),
    ('pumpkin', 'trailing_vine'),
    ('ridge_gourd', 'trailing_vine'),
    ('snake_gourd', 'trailing_vine'),
    ('tinda', 'trailing_vine'),
    ('muskmelon', 'trailing_vine'),
    ('watermelon', 'trailing_vine'),
    ('grapes', 'trailing_vine'),
    ('kiwi', 'trailing_vine'),
    ('passion_fruit', 'trailing_vine'),
    ('amla', 'tree'),
    ('apple', 'tree'),
    ('apricot', 'tree'),
    ('avocado', 'tree'),
    ('bael', 'tree'),
    ('ber', 'tree'),
    ('breadfruit', 'tree'),
    ('cherry', 'tree'),
    ('custard_apple', 'tree'),
    ('durian', 'tree'),
    ('fig', 'tree'),
    ('guava', 'tree'),
    ('jackfruit', 'tree'),
    ('jamun', 'tree'),
    ('kokum_fruit', 'tree'),
    ('lemon', 'tree'),
    ('litchi', 'tree'),
    ('mango', 'tree'),
    ('mangosteen', 'tree'),
    ('orange', 'tree'),
    ('peach', 'tree'),
    ('pear', 'tree'),
    ('plum', 'tree'),
    ('pomegranate', 'tree'),
    ('rambutan', 'tree'),
    ('sapota', 'tree'),
    ('sweet_lime', 'tree'),
    ('wood_apple', 'tree'),
    ('drumstick', 'tree'),
    ('mulberry', 'tree')
  ) as v(value, plant_form)
 where c.value = v.value
   and not (coalesce(c.metadata, '{}'::jsonb) ? 'plant_form');

-- Check after applying: one row per form with its number of crops, and the
-- active crops still without a form (expected: dragon_fruit only).
select coalesce(metadata->>'plant_form', '(none)') as plant_form, count(*) as crops,
       case when metadata ? 'plant_form' then null else string_agg(value, ', ' order by value) end as crops_without_form
  from public.crops
 where is_active is not false
 group by metadata->>'plant_form', metadata ? 'plant_form'
 order by 1;
