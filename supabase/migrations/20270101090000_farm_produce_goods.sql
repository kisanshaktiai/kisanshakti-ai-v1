-- What exactly a farmer sells: one crop can be several goods (leaves, green plant, dry grain), and goods that are no crop of the
-- list (ginger, dill, flowers, milk, fodder ...) can be sold too.
-- Target: shared project qfklkkzxemsbeniyugiz. Runs once or again with the same result. Deletes nothing.
-- Needs 20261231160000_farm_produce_sale_and_account.sql (live).
--
--   * New table produce_goods: the name in each language, the picture, the measures, after how many days the farmer is asked
--     "still there?", and the names the mandi feed uses. Goods are added, changed or switched off there, without app code.
--   * produce_items and produce_orders remember the goods. Goods already on sale keep working; the farmer is asked once which
--     of the crop's goods they are (produce_my_sale gives goods_choices).
--   * A customer who is the farmer himself gets his own goods in a separate list ("mine"). They still cannot be ordered.
--   * New measures: sheaf, litre, hundred, gram. They are offered only for goods that are sold that way.
-- An app version that does not know the goods yet keeps working: it sends no goods, and then the crop is sold as before.
-- The names of goods are not private; produce_goods is closed like the other sale tables and is read through the functions.

-- ================================================================ measures
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'produce_units_base_known' AND conrelid = 'public.produce_units'::regclass) THEN
    ALTER TABLE public.produce_units DROP CONSTRAINT IF EXISTS produce_units_base_check;
    ALTER TABLE public.produce_units ADD CONSTRAINT produce_units_base_known CHECK (base IN ('KG', 'PIECE', 'BUNCH', 'LITRE'));
  END IF;
END
$do$;
ALTER TABLE public.produce_units ADD COLUMN IF NOT EXISTS is_common boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.produce_units.is_common IS 'false: offered only for goods whose own measures name it (litre, gram, sheaf, hundred).';
INSERT INTO public.produce_units (code, label_en, base, base_per_unit, sort_order, is_common) VALUES
  ('PENDI', 'Sheaf', 'BUNCH', 1, 10, false), ('LITRE', 'Litre', 'LITRE', 1, 11, false),
  ('HUNDRED', 'Hundred', 'PIECE', 100, 12, false), ('GRAM', 'Gram', 'KG', 0.001, 13, false)
ON CONFLICT (code) DO NOTHING;

-- ================================================================ goods
CREATE TABLE IF NOT EXISTS public.produce_goods (
  code       text PRIMARY KEY CHECK (code ~ '^[A-Z][A-Z0-9_]{1,39}$'),
  crop_value text,
  group_key  text NOT NULL,
  units      text[] NOT NULL CHECK (cardinality(units) > 0),
  ask_days   integer CHECK (ask_days IS NULL OR ask_days BETWEEN 1 AND 365),
  names      jsonb NOT NULL CHECK (coalesce(names ->> 'en', '') <> ''),
  hints      jsonb,
  feed_names text[] NOT NULL DEFAULT '{}',
  picture    text,
  basis      text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active  boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS produce_goods_crop_idx ON public.produce_goods (crop_value) WHERE crop_value IS NOT NULL;
COMMENT ON TABLE  public.produce_goods IS 'Goods a farmer sells. Several rows of one crop: he is asked which one. A crop without a row is sold as the crop itself.';
COMMENT ON COLUMN public.produce_goods.crop_value IS 'crops.value. NULL: goods that are no crop of the crops table.';
COMMENT ON COLUMN public.produce_goods.group_key IS 'The heading it stands under; a crop group or flowers, spices, farm_made, fodder, other.';
COMMENT ON COLUMN public.produce_goods.ask_days IS 'Days until the farmer is asked whether the goods are still there; hidden from customers after twice as many. NULL: the days of its group.';
COMMENT ON COLUMN public.produce_goods.names IS 'Name by app language, {"en": ..., "hi": ..., "mr": ...}. English is used for a language that is missing.';
COMMENT ON COLUMN public.produce_goods.feed_names IS 'market_prices.crop_name of exactly these goods. Empty: no mandi rate is shown.';
COMMENT ON COLUMN public.produce_goods.picture IS 'A picture shipped with the app (goods-pictures/<picture>.webp) or a full https address. NULL: the photo of the crop.';
COMMENT ON COLUMN public.produce_goods.basis IS 'Where it is shown that farmers sell this.';
ALTER TABLE public.produce_goods ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.produce_goods FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.produce_goods TO service_role;

INSERT INTO public.produce_goods (code, crop_value, group_key, units, ask_days, names, hints, feed_names, picture, basis, sort_order) VALUES
  ('CHICKPEA_LEAF', 'chickpea', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Chickpea leaves", "hi": "चने का साग", "mr": "हरभरा भाजी"}', '{"en": "Only the tender plucked leaves", "hi": "सिर्फ तोड़ी हुई कोमल पत्तियाँ", "mr": "फक्त खुडलेली कोवळी पाने"}', '{"हरभरा (भाजी)"}', 'chickpea_leaf', 'Mandi feed (market_prices)', 1),
  ('CHICKPEA_PLANT', 'chickpea', 'vegetables', '{"PENDI","KG"}', 2, '{"en": "Green chickpea plants", "hi": "हरा चना (पौधे सहित)", "mr": "हरभरा पेंडी"}', '{"en": "The whole green plant with its pods", "hi": "फलियों के साथ पूरा हरा पौधा", "mr": "घाट्यांसह पूर्ण हिरवे झाड"}', '{"हरभरा (पेंडी)"}', 'chickpea_plant', 'Mandi feed (market_prices)', 2),
  ('CHICKPEA_GRAIN', 'chickpea', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry chickpea", "hi": "सूखा चना", "mr": "सुका हरभरा"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"हरभरा"}', 'chickpea_grain', 'Mandi feed (market_prices)', 3003),
  ('CHICKPEA_DAL', 'chickpea', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Chana dal", "hi": "चना दाल", "mr": "हरभरा डाळ"}', '{"en": "Split dal", "hi": "दली हुई दाल", "mr": "भरडलेली डाळ"}', '{"हरभरा डाळ"}', 'chickpea_dal', 'Mandi feed (market_prices)', 3004),
  ('COWPEA_LEAF', 'cowpea', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Cowpea leaves", "hi": "लोबिया का साग", "mr": "चवळी भाजी"}', '{"en": "Only the tender leaves", "hi": "सिर्फ कोमल पत्तियाँ", "mr": "फक्त कोवळी पाने"}', '{"चवळी (पाला)"}', 'cowpea_leaf', 'Mandi feed (market_prices)', 5),
  ('COWPEA_POD', 'cowpea', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Cowpea pods", "hi": "लोबिया की फली", "mr": "चवळी शेंगा"}', '{"en": "Green pods for cooking", "hi": "सब्जी की हरी फलियाँ", "mr": "भाजीच्या हिरव्या शेंगा"}', '{"चवळी (शेंगा)"}', 'cowpea_pod', 'Mandi feed (market_prices)', 6),
  ('COWPEA_GRAIN', 'cowpea', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry cowpea", "hi": "सूखा लोबिया", "mr": "सुकी चवळी"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"चवळी बी"}', 'cowpea_grain', 'Mandi feed (market_prices)', 3007),
  ('PIGEONPEA_GREEN', 'pigeon_pea', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Green pigeon pea pods", "hi": "अरहर की हरी फली", "mr": "तुरीच्या ओल्या शेंगा"}', '{"en": "Green pods for cooking", "hi": "सब्जी की हरी फलियाँ", "mr": "भाजीच्या हिरव्या शेंगा"}', '{"तूर भाजी"}', 'pigeonpea_green', 'Mandi feed (market_prices)', 8),
  ('PIGEONPEA_GRAIN', 'pigeon_pea', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Whole pigeon pea", "hi": "साबुत अरहर", "mr": "सुकी तूर"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"तूर"}', 'pigeonpea_grain', 'Mandi feed (market_prices)', 3009),
  ('PIGEONPEA_DAL', 'pigeon_pea', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Tur dal", "hi": "अरहर दाल", "mr": "तूर डाळ"}', '{"en": "Split dal", "hi": "दली हुई दाल", "mr": "भरडलेली डाळ"}', '{"तूर डाळ"}', 'pigeonpea_dal', 'Mandi feed (market_prices)', 3010),
  ('MOONG_GREEN', 'green_gram', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Green moong pods", "hi": "मूंग की हरी फली", "mr": "मुगाच्या ओल्या शेंगा"}', '{"en": "Green pods", "hi": "हरी फलियाँ", "mr": "हिरव्या शेंगा"}', '{}', 'moong_green', 'Founder, senior agronomist (2027-01-01)', 11),
  ('MOONG_GRAIN', 'green_gram', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Whole moong", "hi": "साबुत मूंग", "mr": "सुके मूग"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"मूग"}', 'moong_grain', 'Mandi feed (market_prices)', 3012),
  ('MOONG_DAL', 'green_gram', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Moong dal", "hi": "मूंग दाल", "mr": "मूग डाळ"}', '{"en": "Split dal", "hi": "दली हुई दाल", "mr": "भरडलेली डाळ"}', '{"मूग डाळ"}', 'moong_dal', 'Mandi feed (market_prices)', 3013),
  ('URAD_GREEN', 'black_gram', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Green urad pods", "hi": "उड़द की हरी फली", "mr": "उडदाच्या ओल्या शेंगा"}', '{"en": "Green pods", "hi": "हरी फलियाँ", "mr": "हिरव्या शेंगा"}', '{}', 'urad_green', 'Founder, senior agronomist (2027-01-01)', 14),
  ('URAD_GRAIN', 'black_gram', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Whole urad", "hi": "साबुत उड़द", "mr": "सुके उडीद"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"उडीद"}', 'urad_grain', 'Mandi feed (market_prices)', 3015),
  ('URAD_DAL', 'black_gram', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Urad dal", "hi": "उड़द दाल", "mr": "उडीद डाळ"}', '{"en": "Split dal", "hi": "दली हुई दाल", "mr": "भरडलेली डाळ"}', '{"उडीद डाळ"}', 'urad_dal', 'Mandi feed (market_prices)', 3016),
  ('LENTIL_GRAIN', 'lentil', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Whole masoor", "hi": "साबुत मसूर", "mr": "अख्खा मसूर"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"मसूर"}', 'lentil_grain', 'Mandi feed (market_prices)', 3017),
  ('LENTIL_DAL', 'lentil', 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Masoor dal", "hi": "मसूर दाल", "mr": "मसूर डाळ"}', '{"en": "Split dal", "hi": "दली हुई दाल", "mr": "भरडलेली डाळ"}', '{"मसूर डाळ"}', NULL, 'Mandi feed (market_prices)', 3018),
  ('SOYBEAN_GREEN', 'soybean', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Green soybean pods", "hi": "सोयाबीन की हरी फली", "mr": "सोयाबीनच्या ओल्या शेंगा"}', '{"en": "Green pods for cooking", "hi": "सब्जी की हरी फलियाँ", "mr": "भाजीच्या हिरव्या शेंगा"}', '{}', 'soybean_green', 'ICAR (vegetable soybean)', 19),
  ('SOYBEAN_GRAIN', 'soybean', 'oilseeds', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry soybean", "hi": "सूखा सोयाबीन", "mr": "सुके सोयाबीन"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"सोयाबिन"}', 'soybean_grain', 'Mandi feed (market_prices)', 4020),
  ('GROUNDNUT_FRESH', 'groundnut', 'oilseeds', '{"KG","CRATE","SACK","QUINTAL"}', 3, '{"en": "Fresh groundnut pods", "hi": "ताज़ी मूंगफली", "mr": "भुईमूग ओली शेंग"}', '{"en": "Just dug out", "hi": "अभी खोदी हुई", "mr": "नुकतीच काढलेली"}', '{"भुईमुग शेंग (ओली)"}', 'groundnut_fresh', 'Mandi feed (market_prices)', 4021),
  ('GROUNDNUT_DRY', 'groundnut', 'oilseeds', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry groundnut pods", "hi": "सूखी मूंगफली", "mr": "भुईमूग सुकी शेंग"}', '{"en": "Dried, in the shell", "hi": "सुखाई हुई, छिलके सहित", "mr": "वाळवलेली, फोलासह"}', '{"भुईमुग शेंग (सुकी)"}', 'groundnut_dry', 'Mandi feed (market_prices)', 4022),
  ('GROUNDNUT_KERNEL', 'groundnut', 'oilseeds', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Groundnut kernels", "hi": "मूंगफली दाना", "mr": "शेंगदाणे"}', '{"en": "Shelled kernels", "hi": "छिलका निकाले हुए दाने", "mr": "फोडलेले दाणे"}', '{"शेंगदाणे"}', 'groundnut_kernel', 'Mandi feed (market_prices)', 4023),
  ('SAFFLOWER_LEAF', 'safflower', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Safflower leaves", "hi": "कुसुम का साग", "mr": "करडई भाजी"}', '{"en": "Only the tender leaves", "hi": "सिर्फ कोमल पत्तियाँ", "mr": "फक्त कोवळी पाने"}', '{"करडई (भाजी)"}', 'safflower_leaf', 'Mandi feed (market_prices)', 24),
  ('SAFFLOWER_SEED', 'safflower', 'oilseeds', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Safflower seed", "hi": "कुसुम बीज", "mr": "करडई"}', '{"en": "Seed after threshing", "hi": "मड़ाई के बाद का बीज", "mr": "मळणीनंतरचे बी"}', '{"करडई"}', 'safflower_seed', 'Mandi feed (market_prices)', 4025),
  ('MUSTARD_LEAF', 'mustard', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Mustard leaves", "hi": "सरसों का साग", "mr": "मोहरीची भाजी"}', '{"en": "Only the tender leaves", "hi": "सिर्फ कोमल पत्तियाँ", "mr": "फक्त कोवळी पाने"}', '{"राई(मोहरी भाजी)"}', 'mustard_leaf', 'Mandi feed (market_prices)', 26),
  ('MUSTARD_SEED', 'mustard', 'oilseeds', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Mustard seed", "hi": "सरसों", "mr": "मोहरी"}', '{"en": "Seed after threshing", "hi": "मड़ाई के बाद का बीज", "mr": "मळणीनंतरचे बी"}', '{"मोहरी"}', 'mustard_seed', 'Mandi feed (market_prices)', 4027),
  ('MAIZE_COB', 'maize', 'vegetables', '{"PIECE","DOZEN","KG","SACK"}', 2, '{"en": "Green maize cobs", "hi": "भुट्टा", "mr": "मक्याची कणसे"}', '{"en": "Green cobs for eating", "hi": "खाने के हरे भुट्टे", "mr": "खाण्याची ओली कणसे"}', '{"मका (कणीस)"}', 'maize_cob', 'Mandi feed (market_prices)', 28),
  ('MAIZE_GRAIN', 'maize', 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Maize grain", "hi": "मक्का दाना", "mr": "मका (दाणे)"}', '{"en": "Dry shelled grain", "hi": "सूखा निकाला हुआ दाना", "mr": "सोललेले सुके दाणे"}', '{"मका"}', 'maize_grain', 'Mandi feed (market_prices)', 2029),
  ('JOWAR_GRAIN', 'jowar', 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Jowar grain", "hi": "ज्वार", "mr": "ज्वारी"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"ज्वारी"}', 'jowar_grain', 'Mandi feed (market_prices)', 2030),
  ('JOWAR_HURDA', 'jowar', 'vegetables', '{"KG","PENDI"}', 2, '{"en": "Tender jowar (hurda)", "hi": "ज्वार का हुरड़ा", "mr": "ज्वारीचा हुरडा"}', '{"en": "Tender green grain", "hi": "कोमल हरा दाना", "mr": "कोवळे हिरवे दाणे"}', '{}', 'jowar_hurda', 'MPKV hurda varieties; Agrowon; PARI', 31),
  ('JOWAR_KADBA', 'jowar', 'fodder', '{"PENDI","QUINTAL","TONNE"}', NULL, '{"en": "Jowar stover (kadba)", "hi": "ज्वार की कड़बी", "mr": "ज्वारीचा कडबा"}', '{"en": "Dry stalks for animals", "hi": "पशुओं के लिए सूखे डंठल", "mr": "जनावरांचा सुका चारा"}', '{"कडबा"}', 'jowar_kadba', 'Mandi feed (market_prices)', 9032),
  ('BAJRA_GRAIN', 'bajra', 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Bajra grain", "hi": "बाजरा", "mr": "बाजरी"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"बाजरी"}', 'bajra_grain', 'Mandi feed (market_prices)', 2033),
  ('BAJRA_HURDA', 'bajra', 'vegetables', '{"KG","PENDI"}', 2, '{"en": "Tender bajra (hurda)", "hi": "बाजरे का हुरड़ा", "mr": "बाजरीचा हुरडा"}', '{"en": "Tender green ears", "hi": "कोमल हरी बालियाँ", "mr": "कोवळी हिरवी कणसे"}', '{}', 'bajra_hurda', 'Founder, senior agronomist (2027-01-01)', 34),
  ('WHEAT_GRAIN', 'wheat', 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Wheat", "hi": "गेहूं", "mr": "गहू"}', '{"en": "Grain after threshing", "hi": "मड़ाई के बाद का दाना", "mr": "मळणीनंतरचे दाणे"}', '{"गहू"}', 'wheat_grain', 'Mandi feed (market_prices)', 2035),
  ('WHEAT_KHAPLI', 'wheat', 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Khapli (emmer) wheat", "hi": "खपली गेहूं", "mr": "खपली गहू"}', '{"en": "The long old variety", "hi": "लंबे दाने की पुरानी किस्म", "mr": "लांब दाण्याचा जुना गहू"}', '{"खपली"}', 'wheat_khapli', 'Mandi feed (market_prices)', 2036),
  ('WHEAT_HURDA', 'wheat', 'vegetables', '{"KG","PENDI"}', 2, '{"en": "Tender wheat (hurda)", "hi": "गेहूं का हुरड़ा", "mr": "गव्हाचा हुरडा"}', '{"en": "Tender green ears", "hi": "कोमल हरी बालियाँ", "mr": "कोवळ्या हिरव्या ओंब्या"}', '{}', 'wheat_hurda', 'Founder, senior agronomist (2027-01-01)', 37),
  ('RICE_PADDY', 'rice', 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Paddy", "hi": "धान", "mr": "भात (धान)"}', '{"en": "With the husk", "hi": "छिलके सहित", "mr": "फोलासह"}', '{"भात - धान"}', 'rice_paddy', 'Mandi feed (market_prices)', 2038),
  ('RICE_RICE', 'rice', 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Rice", "hi": "चावल", "mr": "तांदूळ"}', '{"en": "Milled and clean", "hi": "कुटाई के बाद साफ चावल", "mr": "गिरणीतून काढलेला"}', '{"तांदूळ"}', 'rice_rice', 'Mandi feed (market_prices)', 2039),
  ('FENUGREEK_LEAF', 'fenugreek', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Methi leaves", "hi": "मेथी का साग", "mr": "मेथी भाजी"}', '{"en": "Green leaves", "hi": "हरी पत्तियाँ", "mr": "हिरवी पाने"}', '{"मेथी भाजी"}', 'fenugreek_leaf', 'Mandi feed (market_prices)', 40),
  ('FENUGREEK_SEED', 'fenugreek', 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Methi seed", "hi": "मेथी दाना", "mr": "मेथी दाणे"}', '{"en": "Dry seed", "hi": "सूखा बीज", "mr": "सुके बी"}', '{"मेथी बी"}', 'fenugreek_seed', 'Mandi feed (market_prices)', 6041),
  ('CORIANDER_LEAF', 'coriander_veg', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Coriander leaves", "hi": "हरा धनिया", "mr": "कोथिंबीर"}', '{"en": "Green leaves", "hi": "हरी पत्तियाँ", "mr": "हिरवी पाने"}', '{"कोथिंबिर"}', 'coriander_leaf', 'Mandi feed (market_prices)', 42),
  ('CORIANDER_SEED', 'coriander_veg', 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Coriander seed", "hi": "सूखा धनिया", "mr": "धने"}', '{"en": "Dry seed", "hi": "सूखा बीज", "mr": "सुके बी"}', '{"धने"}', 'coriander_seed', 'Mandi feed (market_prices)', 6043),
  ('ONION_GREEN', 'onion', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Spring onion", "hi": "हरा प्याज", "mr": "कांदा पात"}', '{"en": "Green tops in a bunch", "hi": "हरी पत्तियों की गड्डी", "mr": "हिरवी पात, जुडीत"}', '{"कांदा पात"}', 'onion_green', 'Mandi feed (market_prices)', 44),
  ('ONION_BULB', 'onion', 'vegetables', '{"KG","SACK","QUINTAL","CRATE"}', 7, '{"en": "Onion", "hi": "प्याज", "mr": "कांदा"}', '{"en": "The full-grown bulb", "hi": "पूरा बढ़ा हुआ प्याज", "mr": "पूर्ण वाढलेला कांदा"}', '{"कांदा"}', 'onion_bulb', 'Mandi feed (market_prices)', 45),
  ('GARLIC_GREEN', 'garlic', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Green garlic", "hi": "हरा लहसुन", "mr": "ओला लसूण"}', '{"en": "With its green leaves", "hi": "हरी पत्तियों सहित", "mr": "हिरव्या पातीसह"}', '{}', 'garlic_green', 'Common farm product; no published price list checked', 46),
  ('GARLIC_BULB', 'garlic', 'vegetables', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry garlic", "hi": "सूखा लहसुन", "mr": "सुका लसूण"}', '{"en": "Dried bulbs", "hi": "सुखाई हुई गांठें", "mr": "वाळवलेले गड्डे"}', '{"लसूण"}', NULL, 'Mandi feed (market_prices)', 47),
  ('CHILLI_GREEN', 'chilli', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Green chilli", "hi": "हरी मिर्च", "mr": "हिरवी मिरची"}', '{"en": "Fresh green", "hi": "ताज़ी हरी", "mr": "ताजी हिरवी"}', '{"मिरची (हिरवी)"}', 'chilli_green', 'Mandi feed (market_prices)', 48),
  ('CHILLI_DRY', 'chilli', 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry red chilli", "hi": "सूखी लाल मिर्च", "mr": "सुकी लाल मिरची"}', '{"en": "Dried red", "hi": "सुखाई हुई लाल", "mr": "वाळवलेली लाल"}', '{"मिरची (लाल)"}', 'chilli_dry', 'Mandi feed (market_prices)', 6049),
  ('RADISH_ROOT', 'radish', 'vegetables', '{"BUNCH","KG","SACK"}', 2, '{"en": "Radish", "hi": "मूली", "mr": "मुळा"}', '{"en": "The root, with leaves", "hi": "जड़, पत्तियों सहित", "mr": "पाल्यासह मुळा"}', '{"मुळा"}', NULL, 'Mandi feed (market_prices)', 50),
  ('RADISH_POD', 'radish', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Radish pods", "hi": "मूली की फली (मोगरी)", "mr": "मुळ्याच्या शेंगा"}', '{"en": "Green pods for cooking", "hi": "सब्जी की हरी फलियाँ", "mr": "भाजीच्या हिरव्या शेंगा"}', '{"मुळाशेंगा"}', 'radish_pod', 'Mandi feed (market_prices)', 51),
  ('BEETROOT_ROOT', 'beetroot', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Beetroot", "hi": "चुकंदर", "mr": "बीट"}', '{"en": "The red root", "hi": "लाल जड़", "mr": "लाल कंद"}', '{"बीट"}', NULL, 'Mandi feed (market_prices)', 52),
  ('BEETROOT_LEAF', 'beetroot', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Beet leaves", "hi": "चुकंदर के पत्ते", "mr": "बीटची पाने"}', '{"en": "Only the leaves", "hi": "सिर्फ पत्तियाँ", "mr": "फक्त पाने"}', '{}', 'beetroot_leaf', 'Founder, senior agronomist (2027-01-01)', 53),
  ('DRUMSTICK_POD', 'drumstick', 'vegetables', '{"KG","BUNCH","SACK"}', 2, '{"en": "Drumstick pods", "hi": "सहजन की फली", "mr": "शेवग्याच्या शेंगा"}', '{"en": "The long pods", "hi": "लंबी फलियाँ", "mr": "लांब शेंगा"}', '{"शेवगा"}', NULL, 'Mandi feed (market_prices)', 54),
  ('DRUMSTICK_LEAF', 'drumstick', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Drumstick leaves", "hi": "सहजन के पत्ते", "mr": "शेवग्याचा पाला"}', '{"en": "Only the leaves", "hi": "सिर्फ पत्तियाँ", "mr": "फक्त पाने"}', '{}', 'drumstick_leaf', 'ICAR magazine Indian Horticulture', 55),
  ('DRUMSTICK_FLOWER', 'drumstick', 'vegetables', '{"KG"}', 2, '{"en": "Drumstick flowers", "hi": "सहजन के फूल", "mr": "शेवग्याची फुले"}', '{"en": "Flowers for cooking", "hi": "सब्जी के फूल", "mr": "भाजीची फुले"}', '{}', 'drumstick_flower', 'ICAR magazine Indian Horticulture', 56),
  ('MANGO_RAW', 'mango', 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 3, '{"en": "Raw mango", "hi": "कच्चा आम (कैरी)", "mr": "कैरी"}', '{"en": "Green, for pickle and cooking", "hi": "हरा, अचार और सब्जी के लिए", "mr": "हिरवी, लोणच्यासाठी"}', '{"कैरी"}', 'mango_raw', 'Mandi feed (market_prices)', 57),
  ('MANGO_RIPE', 'mango', 'fruits', '{"DOZEN","BOX","KG","CRATE"}', 3, '{"en": "Ripe mango", "hi": "पका आम", "mr": "पिकलेला आंबा"}', '{"en": "Ready to eat", "hi": "खाने के लिए तैयार", "mr": "खाण्यासाठी तयार"}', '{}', NULL, 'Mandi feed (market_prices)', 1058),
  ('BANANA_RAW', 'banana', 'vegetables', '{"KG","DOZEN","CRATE","QUINTAL"}', 3, '{"en": "Raw banana", "hi": "कच्चा केला", "mr": "कच्ची केळी"}', '{"en": "Green, for cooking", "hi": "हरा, सब्जी के लिए", "mr": "हिरवी, भाजीसाठी"}', '{"केळी (कच्ची)"}', 'banana_raw', 'Mandi feed (market_prices)', 59),
  ('BANANA_RIPE', 'banana', 'fruits', '{"DOZEN","KG","CRATE","QUINTAL"}', 3, '{"en": "Banana", "hi": "केला", "mr": "पिकलेली केळी"}', '{"en": "To eat as a fruit", "hi": "फल की तरह खाने का", "mr": "फळ म्हणून खाण्याची"}', '{"केळी"}', NULL, 'Mandi feed (market_prices)', 1060),
  ('PAPAYA_RAW', 'papaya', 'vegetables', '{"KG","PIECE","QUINTAL"}', 3, '{"en": "Raw papaya", "hi": "कच्चा पपीता", "mr": "कच्ची पपई"}', '{"en": "Green, for cooking", "hi": "हरा, सब्जी के लिए", "mr": "हिरवी, भाजीसाठी"}', '{"पपई (भाजी)"}', 'papaya_raw', 'Mandi feed (market_prices)', 61),
  ('PAPAYA_RIPE', 'papaya', 'fruits', '{"PIECE","KG","CRATE","QUINTAL"}', 3, '{"en": "Ripe papaya", "hi": "पका पपीता", "mr": "पिकलेली पपई"}', '{"en": "Ready to eat", "hi": "खाने के लिए तैयार", "mr": "खाण्यासाठी तयार"}', '{"पपई"}', NULL, 'Mandi feed (market_prices)', 1062),
  ('JACKFRUIT_RAW', 'jackfruit', 'vegetables', '{"PIECE","KG","QUINTAL"}', 3, '{"en": "Raw jackfruit", "hi": "कच्चा कटहल", "mr": "कच्चा फणस"}', '{"en": "Tender, for cooking", "hi": "कोमल, सब्जी के लिए", "mr": "कोवळा, भाजीसाठी"}', '{"फणस (भाजी)"}', 'jackfruit_raw', 'Mandi feed (market_prices)', 63),
  ('JACKFRUIT_RIPE', 'jackfruit', 'fruits', '{"PIECE","KG","QUINTAL"}', 3, '{"en": "Ripe jackfruit", "hi": "पका कटहल", "mr": "पिकलेला फणस"}', '{"en": "Ready to eat", "hi": "खाने के लिए तैयार", "mr": "खाण्यासाठी तयार"}', '{"फणस"}', NULL, 'Mandi feed (market_prices)', 1064),
  ('FIG_FRESH', 'fig', 'fruits', '{"KG","BOX","CRATE"}', 3, '{"en": "Fresh fig", "hi": "ताज़ा अंजीर", "mr": "ताजे अंजीर"}', '{"en": "Ripe and fresh", "hi": "पका और ताज़ा", "mr": "पिकलेले ताजे"}', '{"अंजीर"}', NULL, 'Mandi feed (market_prices)', 1065),
  ('FIG_DRY', 'fig', 'spices', '{"KG","BOX"}', NULL, '{"en": "Dry fig", "hi": "सूखा अंजीर", "mr": "सुके अंजीर"}', '{"en": "Dried fruit", "hi": "सुखाया हुआ फल", "mr": "वाळवलेले फळ"}', '{"अंजीर (सुके)"}', 'fig_dry', 'Mandi feed (market_prices)', 6066),
  ('GRAPES_FRESH', 'grapes', 'fruits', '{"KG","BOX","CRATE"}', 3, '{"en": "Grapes", "hi": "अंगूर", "mr": "द्राक्षे"}', '{"en": "Fresh bunches", "hi": "ताज़े गुच्छे", "mr": "ताजे घड"}', '{"द्राक्ष"}', NULL, 'Mandi feed (market_prices)', 1067),
  ('GRAPES_RAISIN', 'grapes', 'spices', '{"KG","BOX","QUINTAL"}', NULL, '{"en": "Raisins", "hi": "किशमिश", "mr": "बेदाणे"}', '{"en": "Dried grapes", "hi": "सुखाए हुए अंगूर", "mr": "वाळवलेली द्राक्षे"}', '{}', 'grapes_raisin', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6068),
  ('KOKUM_FRESH', 'kokum_fruit', 'fruits', '{"KG","CRATE"}', 3, '{"en": "Fresh kokum", "hi": "ताज़ा कोकम", "mr": "ताजे कोकम (रातांबे)"}', '{"en": "Ripe fruit", "hi": "पका फल", "mr": "पिकलेले फळ"}', '{}', NULL, 'Common farm product; no published price list checked', 1069),
  ('KOKUM_DRY', 'kokum_fruit', 'spices', '{"KG","BOX"}', NULL, '{"en": "Dry kokum (amsul)", "hi": "सूखा कोकम", "mr": "आमसूल"}', '{"en": "Dried skin for cooking", "hi": "खाना बनाने का सूखा छिलका", "mr": "स्वयंपाकाची सुकी साल"}', '{}', 'kokum_dry', 'Common farm product; no published price list checked', 6070),
  ('SUGARCANE_CANE', 'sugarcane', 'cash_crops', '{"PIECE","QUINTAL","TONNE","KG"}', 7, '{"en": "Sugarcane", "hi": "गन्ना", "mr": "ऊस"}', '{"en": "For eating or juice", "hi": "खाने या रस के लिए", "mr": "खाण्यासाठी किंवा रसासाठी"}', '{"उस"}', NULL, 'Mandi feed (market_prices)', 5071),
  ('SUGARCANE_JAGGERY', 'sugarcane', 'farm_made', '{"KG","BOX","QUINTAL"}', NULL, '{"en": "Jaggery", "hi": "गुड़", "mr": "गूळ"}', '{"en": "Made from cane juice", "hi": "गन्ने के रस से बना", "mr": "उसाच्या रसापासून"}', '{"गुळ"}', 'sugarcane_jaggery', 'Mandi feed (market_prices)', 8072),
  ('SUGARCANE_KAKVI', 'sugarcane', 'farm_made', '{"LITRE","KG"}', NULL, '{"en": "Liquid jaggery (kakvi)", "hi": "राब (काकवी)", "mr": "काकवी"}', '{"en": "Thick cane syrup", "hi": "गन्ने का गाढ़ा रस", "mr": "उसाचा घट्ट पाक"}', '{}', 'sugarcane_kakvi', 'Common farm product; no published price list checked', 8073),
  ('SUGARCANE_TOPS', 'sugarcane', 'fodder', '{"PENDI","QUINTAL","TONNE"}', 2, '{"en": "Cane tops", "hi": "गन्ने का अगोला", "mr": "उसाचे वाढे"}', '{"en": "Green tops for animals", "hi": "पशुओं के लिए हरा ऊपरी भाग", "mr": "जनावरांचा हिरवा चारा"}', '{}', 'sugarcane_tops', 'Common farm product; no published price list checked', 9074),
  ('COTTON_KAPAS', 'cotton', 'cash_crops', '{"QUINTAL","KG","SACK"}', NULL, '{"en": "Seed cotton", "hi": "कपास", "mr": "कापूस"}', NULL, '{"कापूस"}', NULL, 'Mandi feed (market_prices)', 5075),
  ('JUTE_FIBRE', 'jute', 'cash_crops', '{"KG","QUINTAL"}', NULL, '{"en": "Jute fibre", "hi": "जूट का रेशा", "mr": "तागाचा धागा"}', '{"en": "Dry fibre", "hi": "सूखा रेशा", "mr": "सुका धागा"}', '{}', 'jute_fibre', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 5076),
  ('JUTE_LEAF', 'jute', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Jute leaves", "hi": "पटुआ साग", "mr": "तागाची भाजी"}', '{"en": "Only the tender leaves", "hi": "सिर्फ कोमल पत्तियाँ", "mr": "फक्त कोवळी पाने"}', '{}', 'jute_leaf', 'Common farm product; no published price list checked', 77),
  ('MESTA_LEAF', 'mesta', 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Ambadi leaves", "hi": "अंबाड़ी का साग", "mr": "अंबाडी भाजी"}', '{"en": "Only the sour leaves", "hi": "सिर्फ खट्टी पत्तियाँ", "mr": "फक्त आंबट पाने"}', '{"अंबाडी भाजी"}', 'mesta_leaf', 'Mandi feed (market_prices)', 78),
  ('MESTA_FIBRE', 'mesta', 'cash_crops', '{"KG","QUINTAL"}', NULL, '{"en": "Mesta fibre", "hi": "मेस्ता का रेशा", "mr": "अंबाडीचा धागा"}', '{"en": "Dry fibre", "hi": "सूखा रेशा", "mr": "सुका धागा"}', '{}', 'mesta_fibre', 'Common farm product; no published price list checked', 5079),
  ('DILL_LEAF', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Dill leaves", "hi": "सोआ साग", "mr": "शेपू"}', NULL, '{"शेपू"}', 'dill_leaf', 'Mandi feed (market_prices)', 80),
  ('CHAKVAT', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Bathua leaves", "hi": "बथुआ", "mr": "चाकवत"}', NULL, '{"चाकवत"}', 'chakvat', 'Mandi feed (market_prices)', 81),
  ('AMBAT_CHUKA', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Sour spinach (chuka)", "hi": "चूका साग", "mr": "आंबट चुका"}', NULL, '{"आंबट चुका"}', 'ambat_chuka', 'Mandi feed (market_prices)', 82),
  ('AMARANTH_LEAF', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Amaranth leaves", "hi": "चौलाई का साग", "mr": "तांदुळजा / माठ"}', NULL, '{"तांदुळजा"}', 'amaranth_leaf', 'Mandi feed (market_prices)', 83),
  ('RAJGIRA_LEAF', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Rajgira leaves", "hi": "राजगिरा साग", "mr": "राजगिरा भाजी"}', NULL, '{"राजगिरा"}', 'rajgira_leaf', 'Mandi feed (market_prices)', 84),
  ('MINT', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Mint", "hi": "पुदीना", "mr": "पुदिना"}', NULL, '{"पुदिना"}', 'mint', 'Mandi feed (market_prices)', 85),
  ('CURRY_LEAF', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Curry leaves", "hi": "कढ़ी पत्ता", "mr": "कढीपत्ता"}', NULL, '{"कढिपत्ता"}', 'curry_leaf', 'Mandi feed (market_prices)', 86),
  ('COLOCASIA_LEAF', NULL, 'vegetables', '{"BUNCH","PIECE","KG"}', 2, '{"en": "Colocasia leaves", "hi": "अरबी के पत्ते", "mr": "अळूची पाने"}', NULL, '{}', 'colocasia_leaf', 'Mandi rate list (commodityratetoday.com index, read 2027-01-01)', 87),
  ('COLOCASIA_ROOT', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 7, '{"en": "Colocasia (arvi)", "hi": "अरबी", "mr": "अळकुडी (अर्वी)"}', NULL, '{"अर्वी"}', 'colocasia_root', 'Mandi feed (market_prices)', 88),
  ('SWEET_POTATO', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 7, '{"en": "Sweet potato", "hi": "शकरकंद", "mr": "रताळी"}', NULL, '{"रताळी"}', 'sweet_potato', 'Mandi feed (market_prices)', 89),
  ('ELEPHANT_YAM', NULL, 'vegetables', '{"KG","PIECE","SACK","QUINTAL"}', 7, '{"en": "Elephant yam", "hi": "जिमीकंद (सूरन)", "mr": "सुरण"}', NULL, '{"सुरण"}', 'elephant_yam', 'Mandi feed (market_prices)', 90),
  ('CASSAVA', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 3, '{"en": "Cassava (tapioca)", "hi": "कसावा (टैपिओका)", "mr": "कसावा (साबुकंद)"}', NULL, '{}', 'cassava', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 91),
  ('TURNIP', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Turnip", "hi": "शलजम", "mr": "सलगम"}', NULL, '{}', 'turnip', 'Common farm product; no published price list checked', 92),
  ('FIELD_BEAN_POD', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Field bean pods (val)", "hi": "सेम की फली", "mr": "वाल / पावटा शेंगा"}', NULL, '{"वाल पापडी","वाल भाजी","वालवड"}', 'field_bean_pod', 'Mandi feed (market_prices)', 93),
  ('FIELD_BEAN_GRAIN', NULL, 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry field bean (val)", "hi": "सूखी सेम के बीज (वाल)", "mr": "सुके वाल"}', NULL, '{"वाल"}', 'field_bean_grain', 'Mandi feed (market_prices)', 3094),
  ('DOUBLE_BEAN', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Double bean", "hi": "डबल बीन", "mr": "डबल बी"}', NULL, '{"डबल बी"}', 'double_bean', 'Mandi feed (market_prices)', 95),
  ('SPINE_GOURD', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Spine gourd", "hi": "ककोड़ा (कंटोला)", "mr": "करटोली (कंटोळी)"}', NULL, '{}', 'spine_gourd', 'Common farm product; no published price list checked', 96),
  ('ZUCCHINI', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Zucchini", "hi": "ज़ुकीनी", "mr": "झुकिनी"}', NULL, '{"झुचीनी"}', 'zucchini', 'Mandi feed (market_prices)', 97),
  ('CHINESE_CABBAGE', NULL, 'vegetables', '{"PIECE","KG","CRATE"}', 2, '{"en": "Chinese cabbage", "hi": "चीनी पत्ता गोभी", "mr": "चायनीज कोबी"}', NULL, '{"चायना कोबी"}', 'chinese_cabbage', 'Mandi feed (market_prices)', 98),
  ('PAK_CHOI', NULL, 'vegetables', '{"KG","BUNCH","CRATE"}', 2, '{"en": "Pak choi", "hi": "पाक चोई", "mr": "पाक चोय"}', NULL, '{"पोकचा"}', 'pak_choi', 'Mandi feed (market_prices)', 99),
  ('CHERRY_TOMATO', NULL, 'vegetables', '{"KG","BOX","CRATE"}', 2, '{"en": "Cherry tomato", "hi": "चेरी टमाटर", "mr": "चेरी टोमॅटो"}', NULL, '{"चेरी टोमॅटो"}', 'cherry_tomato', 'Mandi feed (market_prices)', 100),
  ('BABY_CORN', NULL, 'vegetables', '{"KG","BOX","CRATE"}', 2, '{"en": "Baby corn", "hi": "बेबी कॉर्न", "mr": "बेबी कॉर्न"}', NULL, '{"बेबी कॉर्न"}', 'baby_corn', 'Mandi feed (market_prices)', 101),
  ('MUSHROOM', NULL, 'vegetables', '{"KG","BOX"}', 1, '{"en": "Mushroom", "hi": "मशरूम", "mr": "अळिंबी (मशरूम)"}', NULL, '{}', 'mushroom', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 102),
  ('BANANA_FLOWER', NULL, 'vegetables', '{"PIECE","KG"}', 2, '{"en": "Banana flower", "hi": "केले का फूल", "mr": "केळफूल"}', NULL, '{}', 'banana_flower', 'Common farm product; no published price list checked', 103),
  ('BANANA_LEAF', NULL, 'other', '{"PIECE","DOZEN","HUNDRED"}', 2, '{"en": "Banana leaves", "hi": "केले के पत्ते", "mr": "केळीची पाने"}', NULL, '{}', 'banana_leaf', 'Common farm product; no published price list checked', 10104),
  ('PUMPKIN_FLOWER', NULL, 'vegetables', '{"BUNCH","KG"}', 1, '{"en": "Pumpkin flowers", "hi": "कद्दू के फूल", "mr": "भोपळ्याची फुले"}', NULL, '{}', 'pumpkin_flower', 'Common farm product; no published price list checked', 105),
  ('PUMPKIN_LEAF', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Pumpkin leaves", "hi": "कद्दू का साग", "mr": "भोपळ्याची पाने"}', NULL, '{}', 'pumpkin_leaf', 'Common farm product; no published price list checked', 106),
  ('WATER_CHESTNUT', NULL, 'fruits', '{"KG","SACK","QUINTAL"}', 3, '{"en": "Water chestnut", "hi": "सिंघाड़ा", "mr": "शिंगाडा"}', NULL, '{}', 'water_chestnut', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 1107),
  ('COCONUT_TENDER', NULL, 'fruits', '{"PIECE","DOZEN","HUNDRED"}', 7, '{"en": "Tender coconut", "hi": "हरा नारियल", "mr": "शहाळे"}', NULL, '{"शहाळे"}', 'coconut_tender', 'Mandi feed (market_prices)', 1108),
  ('COCONUT', NULL, 'fruits', '{"PIECE","DOZEN","HUNDRED","KG"}', NULL, '{"en": "Coconut", "hi": "नारियल", "mr": "नारळ"}', NULL, '{"नारळ"}', 'coconut', 'Mandi feed (market_prices)', 1109),
  ('DATE_FRESH', NULL, 'fruits', '{"KG","BOX","CRATE"}', 3, '{"en": "Fresh dates", "hi": "ताज़ा खजूर", "mr": "ताजा खजूर"}', NULL, '{}', 'date_fresh', 'Common farm product; no published price list checked', 1110),
  ('TAMARIND', NULL, 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Tamarind", "hi": "इमली", "mr": "चिंच"}', NULL, '{"चिंच"}', 'tamarind', 'Mandi feed (market_prices)', 6111),
  ('GINGER', NULL, 'spices', '{"KG","SACK","QUINTAL"}', 7, '{"en": "Fresh ginger", "hi": "अदरक", "mr": "आले"}', NULL, '{"आले"}', 'ginger', 'Mandi feed (market_prices)', 6112),
  ('DRY_GINGER', NULL, 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry ginger", "hi": "सोंठ", "mr": "सुंठ"}', NULL, '{"आले (सुंठ)"}', 'dry_ginger', 'Mandi feed (market_prices)', 6113),
  ('TURMERIC_FRESH', NULL, 'spices', '{"KG","SACK","QUINTAL"}', 7, '{"en": "Fresh turmeric", "hi": "कच्ची हल्दी", "mr": "ओली हळद"}', NULL, '{}', 'turmeric_fresh', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6114),
  ('TURMERIC_DRY', NULL, 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Dry turmeric", "hi": "सूखी हल्दी", "mr": "हळद (हळकुंड)"}', NULL, '{"हळद/ हळकुंड"}', 'turmeric_dry', 'Mandi feed (market_prices)', 6115),
  ('CUMIN', NULL, 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Cumin", "hi": "जीरा", "mr": "जिरे"}', NULL, '{"जिरे"}', 'cumin', 'Mandi feed (market_prices)', 6116),
  ('AJWAIN', NULL, 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Ajwain", "hi": "अजवाइन", "mr": "ओवा"}', NULL, '{"ओवा"}', 'ajwain', 'Mandi feed (market_prices)', 6117),
  ('FENNEL', NULL, 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Fennel", "hi": "सौंफ", "mr": "बडीशेप"}', NULL, '{"बडिशेप"}', 'fennel', 'Mandi feed (market_prices)', 6118),
  ('BLACK_PEPPER', NULL, 'spices', '{"KG","SACK"}', NULL, '{"en": "Black pepper", "hi": "काली मिर्च", "mr": "काळी मिरी"}', NULL, '{"मिरे"}', 'black_pepper', 'Mandi feed (market_prices)', 6119),
  ('CARDAMOM', NULL, 'spices', '{"KG","BOX"}', NULL, '{"en": "Cardamom", "hi": "इलायची", "mr": "वेलची"}', NULL, '{"वेलची"}', 'cardamom', 'Mandi feed (market_prices)', 6120),
  ('CINNAMON', NULL, 'spices', '{"KG","BOX"}', NULL, '{"en": "Cinnamon", "hi": "दालचीनी", "mr": "दालचिनी"}', NULL, '{"दालचिनी"}', 'cinnamon', 'Mandi feed (market_prices)', 6121),
  ('CLOVE', NULL, 'spices', '{"KG","BOX"}', NULL, '{"en": "Clove", "hi": "लौंग", "mr": "लवंग"}', NULL, '{}', 'clove', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6122),
  ('NUTMEG', NULL, 'spices', '{"KG","BOX"}', NULL, '{"en": "Nutmeg", "hi": "जायफल", "mr": "जायफळ"}', NULL, '{}', 'nutmeg', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6123),
  ('CASHEW_NUT', NULL, 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Cashew nut in shell", "hi": "काजू (छिलके सहित)", "mr": "काजू बी"}', NULL, '{}', 'cashew_nut', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6124),
  ('CASHEW_KERNEL', NULL, 'spices', '{"KG","BOX"}', NULL, '{"en": "Cashew kernels", "hi": "काजू गिरी", "mr": "काजूगर"}', NULL, '{"काजू"}', 'cashew_kernel', 'Mandi feed (market_prices)', 6125),
  ('ALMOND', NULL, 'spices', '{"KG","BOX","SACK"}', NULL, '{"en": "Almond", "hi": "बादाम", "mr": "बदाम"}', NULL, '{"बदाम"}', 'almond', 'Mandi feed (market_prices)', 6126),
  ('WALNUT', NULL, 'spices', '{"KG","BOX","SACK"}', NULL, '{"en": "Walnut", "hi": "अखरोट", "mr": "अक्रोड"}', NULL, '{}', 'walnut', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6127),
  ('ARECANUT', NULL, 'spices', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Arecanut", "hi": "सुपारी", "mr": "सुपारी"}', NULL, '{"सुपारी"}', 'arecanut', 'Mandi feed (market_prices)', 6128),
  ('MAKHANA', NULL, 'spices', '{"KG","SACK"}', NULL, '{"en": "Makhana", "hi": "मखाना", "mr": "मखाना"}', NULL, '{}', 'makhana', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6129),
  ('RAJGIRA_GRAIN', NULL, 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Rajgira grain", "hi": "राजगिरा दाना", "mr": "राजगिरा (दाणे)"}', NULL, '{}', 'rajgira_grain', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 2130),
  ('BUCKWHEAT', NULL, 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Buckwheat", "hi": "कुट्टू", "mr": "कुट्टू"}', NULL, '{}', 'buckwheat', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 2131),
  ('MARIGOLD', NULL, 'flowers', '{"KG","CRATE","SACK"}', 2, '{"en": "Marigold", "hi": "गेंदा", "mr": "झेंडू"}', NULL, '{"झेंडू"}', 'marigold', 'Mandi feed (market_prices)', 7132),
  ('ROSE', NULL, 'flowers', '{"BUNCH","DOZEN","KG","PIECE"}', 2, '{"en": "Rose", "hi": "गुलाब", "mr": "गुलाब"}', NULL, '{"गुलाब"}', 'rose', 'Mandi feed (market_prices)', 7133),
  ('CHRYSANTHEMUM', NULL, 'flowers', '{"KG","BUNCH"}', 2, '{"en": "Chrysanthemum", "hi": "सेवंती (गुलदाउदी)", "mr": "शेवंती"}', NULL, '{"शेवंती"}', 'chrysanthemum', 'Mandi feed (market_prices)', 7134),
  ('TUBEROSE', NULL, 'flowers', '{"KG","BUNCH"}', 2, '{"en": "Tuberose", "hi": "रजनीगंधा", "mr": "निशिगंध (गुलछडी)"}', NULL, '{"गुलछडी/निशिगंध"}', 'tuberose', 'Mandi feed (market_prices)', 7135),
  ('JASMINE', NULL, 'flowers', '{"KG"}', 1, '{"en": "Jasmine", "hi": "मोगरा / चमेली", "mr": "मोगरा / जुई"}', NULL, '{"जुई"}', 'jasmine', 'Mandi feed (market_prices)', 7136),
  ('GERBERA', NULL, 'flowers', '{"BUNCH","PIECE","DOZEN"}', 2, '{"en": "Gerbera", "hi": "जरबेरा", "mr": "जरबेरा"}', NULL, '{"जरबेरा"}', 'gerbera', 'Mandi feed (market_prices)', 7137),
  ('CARNATION', NULL, 'flowers', '{"BUNCH","PIECE","DOZEN"}', 2, '{"en": "Carnation", "hi": "कार्नेशन", "mr": "कार्नेशन"}', NULL, '{"कार्नेशन"}', 'carnation', 'Mandi feed (market_prices)', 7138),
  ('GLADIOLUS', NULL, 'flowers', '{"BUNCH","DOZEN","PIECE"}', 2, '{"en": "Gladiolus", "hi": "ग्लेडियोलस", "mr": "ग्लॅडिओलस"}', NULL, '{"ग्लॅडीओ"}', 'gladiolus', 'Mandi feed (market_prices)', 7139),
  ('ASTER', NULL, 'flowers', '{"BUNCH","KG"}', 2, '{"en": "Aster", "hi": "एस्टर", "mr": "ॲस्टर"}', NULL, '{"अस्टर"}', 'aster', 'Mandi feed (market_prices)', 7140),
  ('CHAMPA', NULL, 'flowers', '{"PIECE","DOZEN","KG"}', 1, '{"en": "Champa", "hi": "चंपा", "mr": "चाफा"}', NULL, '{"चाफा"}', 'champa', 'Mandi feed (market_prices)', 7141),
  ('HIBISCUS', NULL, 'flowers', '{"PIECE","DOZEN","KG"}', 1, '{"en": "Hibiscus", "hi": "गुड़हल", "mr": "जास्वंद"}', NULL, '{"जास्वंद"}', 'hibiscus', 'Mandi feed (market_prices)', 7142),
  ('GYPSOPHILA', NULL, 'flowers', '{"BUNCH","KG"}', 2, '{"en": "Gypsophila", "hi": "जिप्सोफिला", "mr": "जिप्सोफिला"}', NULL, '{"जिप्सि"}', 'gypsophila', 'Mandi feed (market_prices)', 7143),
  ('LOTUS', NULL, 'flowers', '{"PIECE","DOZEN","BUNCH"}', 1, '{"en": "Lotus", "hi": "कमल", "mr": "कमळ"}', NULL, '{}', 'lotus', 'Mandi rate list (commodityratetoday.com index, read 2027-01-01)', 7144),
  ('MILK', NULL, 'farm_made', '{"LITRE"}', 1, '{"en": "Milk", "hi": "दूध", "mr": "दूध"}', NULL, '{}', 'milk', 'Common farm product; no published price list checked', 8145),
  ('GHEE', NULL, 'farm_made', '{"KG","LITRE"}', NULL, '{"en": "Ghee", "hi": "घी", "mr": "तूप"}', NULL, '{"तूप"}', 'ghee', 'Mandi feed (market_prices)', 8146),
  ('EGGS', NULL, 'farm_made', '{"PIECE","DOZEN","HUNDRED"}', 7, '{"en": "Eggs", "hi": "अंडे", "mr": "अंडी"}', NULL, '{}', 'eggs', 'Common farm product; no published price list checked', 8147),
  ('HONEY', NULL, 'farm_made', '{"KG","BOX"}', NULL, '{"en": "Honey", "hi": "शहद", "mr": "मध"}', NULL, '{}', 'honey', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 8148),
  ('GREEN_FODDER', NULL, 'fodder', '{"PENDI","QUINTAL","TONNE","KG"}', 2, '{"en": "Green fodder", "hi": "हरा चारा", "mr": "हिरवा चारा"}', NULL, '{}', 'green_fodder', 'Common farm product; no published price list checked', 9149),
  ('DRY_FODDER', NULL, 'fodder', '{"PENDI","QUINTAL","TONNE","SACK"}', NULL, '{"en": "Dry fodder and straw", "hi": "भूसा / पुआल", "mr": "भुसा / पेंढा"}', NULL, '{}', 'dry_fodder', 'Common farm product; no published price list checked', 9150),
  ('SILAGE', NULL, 'fodder', '{"KG","SACK","QUINTAL","TONNE"}', NULL, '{"en": "Silage", "hi": "साइलेज", "mr": "मुरघास"}', NULL, '{}', 'silage', 'Common farm product; no published price list checked', 9151),
  ('BETEL_LEAF', NULL, 'other', '{"HUNDRED","DOZEN","BUNCH"}', 2, '{"en": "Betel leaves", "hi": "पान के पत्ते", "mr": "विड्याची पाने"}', NULL, '{}', 'betel_leaf', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 10152),
  ('ALOE_VERA', NULL, 'other', '{"KG","PIECE","QUINTAL"}', 7, '{"en": "Aloe vera", "hi": "एलोवेरा (ग्वारपाठा)", "mr": "कोरफड"}', NULL, '{}', 'aloe_vera', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 10153),
  ('LEMONGRASS', NULL, 'other', '{"BUNCH","KG"}', 2, '{"en": "Lemongrass", "hi": "लेमन ग्रास", "mr": "गवती चहा"}', NULL, '{}', 'lemongrass', 'Common farm product; no published price list checked', 10154),
  ('TULSI', NULL, 'other', '{"BUNCH","KG"}', 2, '{"en": "Tulsi", "hi": "तुलसी", "mr": "तुळस"}', NULL, '{}', 'tulsi', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 10155),
  ('ASHWAGANDHA', NULL, 'other', '{"KG","SACK"}', NULL, '{"en": "Ashwagandha root", "hi": "अश्वगंधा की जड़", "mr": "अश्वगंधा मुळी"}', NULL, '{}', 'ashwagandha', 'Mandi rate list (commodityratetoday.com index, read 2027-01-01)', 10156),
  ('COFFEE', NULL, 'other', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Coffee beans", "hi": "कॉफी के दाने", "mr": "कॉफी बी"}', NULL, '{}', 'coffee', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 10157),
  ('TEA_LEAF', NULL, 'other', '{"KG","SACK"}', 1, '{"en": "Green tea leaves", "hi": "चाय की हरी पत्तियाँ", "mr": "चहाची हिरवी पाने"}', NULL, '{}', 'tea_leaf', 'Common farm product; no published price list checked', 10158),
  ('SILK_COCOON', NULL, 'other', '{"KG","SACK"}', 3, '{"en": "Silk cocoons", "hi": "रेशम के कोये", "mr": "रेशीम कोष"}', NULL, '{"रेशीम कोष"}', 'silk_cocoon', 'Mandi feed (market_prices)', 10159),
  ('BAMBOO', NULL, 'other', '{"PIECE","HUNDRED"}', NULL, '{"en": "Bamboo", "hi": "बांस", "mr": "बांबू"}', NULL, '{}', 'bamboo', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 10160),
  ('LOTUS_STEM', NULL, 'vegetables', '{"KG","BUNCH"}', 3, '{"en": "Lotus stem", "hi": "कमल ककड़ी", "mr": "कमळ काकडी"}', NULL, '{}', 'lotus_stem', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 161),
  ('CELERY', NULL, 'vegetables', '{"BUNCH","KG"}', 2, '{"en": "Celery", "hi": "सेलरी", "mr": "सेलरी"}', NULL, '{}', 'celery', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 162),
  ('GHERKIN', NULL, 'vegetables', '{"KG","CRATE","SACK","QUINTAL"}', 2, '{"en": "Gherkin", "hi": "घेरकिन (छोटा खीरा)", "mr": "घेरकिन (लहान काकडी)"}', NULL, '{}', 'gherkin', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 163),
  ('KINNOW', NULL, 'fruits', '{"KG","CRATE","BOX","DOZEN"}', 3, '{"en": "Kinnow", "hi": "किन्नू", "mr": "किन्नू"}', NULL, '{}', 'kinnow', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 1164),
  ('PERSIMMON', NULL, 'fruits', '{"KG","BOX","CRATE"}', 3, '{"en": "Persimmon", "hi": "रामफल (जापानी फल)", "mr": "जपानी फळ (पर्सिमॉन)"}', NULL, '{}', 'persimmon', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 1165),
  ('OATS', NULL, 'cereals', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Oats", "hi": "जई", "mr": "ओट्स"}', NULL, '{}', 'oats', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 2166),
  ('GUAR_SEED', NULL, 'pulses', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Guar seed", "hi": "ग्वार बीज", "mr": "गवार बी"}', NULL, '{}', 'guar_seed', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 3167),
  ('LARGE_CARDAMOM', NULL, 'spices', '{"KG","SACK"}', NULL, '{"en": "Large cardamom", "hi": "बड़ी इलायची", "mr": "मोठी वेलची (मसाला)"}', NULL, '{}', 'large_cardamom', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6168),
  ('BAY_LEAF', NULL, 'spices', '{"KG","SACK"}', NULL, '{"en": "Bay leaf", "hi": "तेजपत्ता", "mr": "तमालपत्र"}', NULL, '{}', 'bay_leaf', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6169),
  ('SAFFRON', NULL, 'spices', '{"GRAM"}', NULL, '{"en": "Saffron", "hi": "केसर", "mr": "केशर"}', NULL, '{}', 'saffron', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6170),
  ('CHIRONJI', NULL, 'spices', '{"KG","BOX"}', NULL, '{"en": "Chironji", "hi": "चिरौंजी", "mr": "चारोळी"}', NULL, '{}', 'chironji', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 6171),
  ('LILY', NULL, 'flowers', '{"BUNCH","PIECE","DOZEN"}', 2, '{"en": "Lily", "hi": "लिली", "mr": "लिली"}', NULL, '{}', 'lily', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 7172),
  ('ANTHURIUM', NULL, 'flowers', '{"BUNCH","PIECE","DOZEN"}', 2, '{"en": "Anthurium", "hi": "एंथूरियम", "mr": "अँथुरियम"}', NULL, '{}', 'anthurium', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 7173),
  ('ISABGOL', NULL, 'other', '{"KG","SACK","QUINTAL"}', NULL, '{"en": "Isabgol", "hi": "इसबगोल", "mr": "इसबगोल"}', NULL, '{}', 'isabgol', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 10174),
  ('SAFED_MUSLI', NULL, 'other', '{"KG","SACK"}', NULL, '{"en": "Safed musli", "hi": "सफेद मूसली", "mr": "सफेद मुसळी"}', NULL, '{}', 'safed_musli', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 10175),
  ('HENNA_LEAF', NULL, 'other', '{"KG","BUNCH"}', 2, '{"en": "Henna leaves", "hi": "मेहंदी के पत्ते", "mr": "मेंदीची पाने"}', NULL, '{}', 'henna_leaf', 'e-NAM commodity list (enam.gov.in, read 2027-01-01)', 10176),
  ('FARMYARD_MANURE', NULL, 'other', '{"TONNE","SACK","KG"}', NULL, '{"en": "Farmyard manure", "hi": "गोबर की खाद", "mr": "शेणखत"}', NULL, '{}', 'farmyard_manure', 'Common farm product; no published price list checked', 10177)
ON CONFLICT (code) DO NOTHING;

-- days of the new headings; a number that is already set stays
UPDATE public.system_config
   SET config_value = jsonb_set(config_value, '{ask_again_days}', '{"flowers": 2, "spices": 15, "farm_made": 15, "fodder": 15, "other": 15, "cash_crops": 15}'::jsonb || coalesce(config_value -> 'ask_again_days', '{}'::jsonb))
 WHERE config_key = 'produce_market_policy';

-- ================================================================ goods and orders remember it
ALTER TABLE public.produce_items  ADD COLUMN IF NOT EXISTS goods_code text REFERENCES public.produce_goods(code) ON UPDATE CASCADE;
ALTER TABLE public.produce_orders ADD COLUMN IF NOT EXISTS goods_code text REFERENCES public.produce_goods(code) ON UPDATE CASCADE;
ALTER TABLE public.produce_items  ALTER COLUMN crop_id DROP NOT NULL;
ALTER TABLE public.produce_orders ALTER COLUMN crop_id DROP NOT NULL;
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'produce_items_something' AND conrelid = 'public.produce_items'::regclass) THEN
    ALTER TABLE public.produce_items ADD CONSTRAINT produce_items_something CHECK (crop_id IS NOT NULL OR goods_code IS NOT NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'produce_orders_something' AND conrelid = 'public.produce_orders'::regclass) THEN
    ALTER TABLE public.produce_orders ADD CONSTRAINT produce_orders_something CHECK (crop_id IS NOT NULL OR goods_code IS NOT NULL);
  END IF;
END
$do$;

-- ================================================================ inside helpers
/* The rule of what is sold: of the goods when they are named, else of the crop as before. Nothing when it may not be sold. */
CREATE OR REPLACE FUNCTION public.produce_goods_rule(p_crop_id uuid, p_goods_code text)
 RETURNS TABLE(crop_id uuid, group_key text, units text[]) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT c.id, g.group_key, g.units
    FROM public.produce_goods g LEFT JOIN public.crops c ON c.value = g.crop_value AND c.is_active
   WHERE g.code = p_goods_code AND g.is_active AND (g.crop_value IS NULL) = (c.id IS NULL) AND (p_crop_id IS NULL OR p_crop_id = c.id)
  UNION ALL
  SELECT p_crop_id, r.group_key, r.units FROM public.produce_rule(p_crop_id) r WHERE p_goods_code IS NULL AND r.can_sell
$function$;

/* How many goods a crop has that can be sold now. */
CREATE OR REPLACE FUNCTION public.produce_goods_count(p_crop_id uuid)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT count(*)::integer FROM public.produce_goods g JOIN public.crops c ON c.value = g.crop_value WHERE c.id = p_crop_id AND g.is_active
$function$;

CREATE OR REPLACE FUNCTION public.produce_ask_days(p_crop_id uuid, p_goods_code text)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce((SELECT coalesce(g.ask_days, (d ->> g.group_key)::integer, (d ->> 'default')::integer) FROM public.produce_goods g WHERE g.code = p_goods_code), public.produce_ask_days(p_crop_id))
    FROM (SELECT public.produce_policy() -> 'ask_again_days' AS d) x
$function$;

/* Goods as every screen may show them. Also for goods switched off later: what was sold keeps its name. */
CREATE OR REPLACE FUNCTION public.produce_goods_card(p_goods_code text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('code', g.code, 'names', g.names, 'picture', g.picture) FROM public.produce_goods g WHERE g.code = p_goods_code
$function$;

/* One order as one side may see it. Name, number and the way to the place only between yes and contact_days after the end. */
CREATE OR REPLACE FUNCTION public.produce_order_card(o public.produce_orders, p_side text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
           'id', o.id, 'item_id', o.item_id, 'crop_id', o.crop_id, 'goods', public.produce_goods_card(o.goods_code), 'unit_code', o.unit_code, 'quantity', o.quantity,
           'base', u.base, 'base_quantity', o.base_quantity, 'unit_price', o.unit_price, 'amount', o.amount, 'currency', o.currency,
           'way', o.way, 'needed_on', o.needed_on, 'status', o.status, 'created_at', o.created_at,
           'expired', o.status = 'ASKED' AND x.late, 'distance_km', o.distance_km,
           'place', CASE WHEN p_side = 'FARMER' THEN o.customer_place ELSE i.place_name END,
           'farmer_given_at', o.farmer_given_at, 'customer_got_at', o.customer_got_at, 'customer_not_got_at', o.customer_not_got_at,
           'farmer_paid_at', o.farmer_paid_at, 'customer_paid_at', o.customer_paid_at, 'payment_method', o.payment_method,
           'done_at', o.done_at, 'closed_by', o.closed_by)
      || CASE WHEN x.open THEN jsonb_build_object('name', a.display_name, 'mobile', a.mobile_number) ELSE '{}'::jsonb END
      || CASE WHEN x.open AND p_side = 'CUSTOMER' AND o.way = 'PICKUP' AND o.status = 'ACCEPTED'
              THEN jsonb_build_object('lat', coalesce(l.center_lat, i.lat), 'lon', coalesce(l.center_lon, i.lon)) ELSE '{}'::jsonb END
      || CASE WHEN p_side = 'FARMER'
              THEN jsonb_build_object('my_stars', o.customer_rating, 'my_tags', o.customer_tags, 'score', public.produce_customer_score(o.customer_id))
                || CASE WHEN public.farm_service_rating_shown(o.customer_rated_at, o.farmer_rated_at)
                        THEN jsonb_build_object('got_goods_stars', o.goods_rating, 'got_tags', o.goods_tags, 'got_stars', o.farmer_rating) ELSE '{}'::jsonb END
              ELSE jsonb_build_object('my_goods_stars', o.goods_rating, 'my_tags', o.goods_tags, 'my_stars', o.farmer_rating)
                || CASE WHEN public.farm_service_rating_shown(o.farmer_rated_at, o.customer_rated_at)
                        THEN jsonb_build_object('got_stars', o.customer_rating, 'got_tags', o.customer_tags) ELSE '{}'::jsonb END END
    FROM public.produce_items i
    JOIN public.produce_units u ON u.code = o.unit_code
    LEFT JOIN public.lands l ON l.id = i.land_id AND l.farmer_id = o.farmer_id AND l.deleted_at IS NULL
    JOIN public.accounts a ON a.id = CASE WHEN p_side = 'FARMER' THEN o.customer_id ELSE o.farmer_id END
    CROSS JOIN LATERAL (SELECT
      o.created_at < now() - make_interval(hours => (public.produce_policy() ->> 'answer_hours')::integer) AS late,
      o.status = 'ACCEPTED' OR (o.status = 'DONE' AND o.done_at > now() - make_interval(days => (public.produce_policy() ->> 'contact_days')::integer)) AS open) x
   WHERE i.id = o.item_id
$function$;

/* One item as its own farmer sees it. */
CREATE OR REPLACE FUNCTION public.produce_item_card(i public.produce_items)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'id', i.id, 'crop_id', i.crop_id, 'goods', public.produce_goods_card(i.goods_code),
    -- put on sale before the goods were known, and the crop has more than one: he is asked which
    'goods_choices', CASE WHEN i.goods_code IS NULL AND public.produce_goods_count(i.crop_id) > 1 THEN
      (SELECT jsonb_agg(public.produce_goods_card(g.code) ORDER BY g.sort_order, g.code) FROM public.produce_goods g JOIN public.crops c ON c.value = g.crop_value WHERE c.id = i.crop_id AND g.is_active) END, 'unit_code', i.unit_code, 'base', u.base, 'base_per_unit', i.base_per_unit,
    'left', round(i.stock_base / i.base_per_unit, 2),
    'total', round((i.stock_base + coalesce((SELECT sum(o.base_quantity) FROM public.produce_orders o WHERE o.item_id = i.id AND o.status IN ('ACCEPTED', 'DONE')), 0)) / i.base_per_unit, 2),
    'price', i.price, 'currency', i.currency, 'sells_loose', i.sells_loose, 'ready_on', i.ready_on, 'pickup', i.pickup, 'delivery', i.delivery,
    'status', i.status, 'place', i.place_name, 'created_at', i.created_at,
    'asks', i.status = 'LIVE' AND i.stock_base > 0 AND i.confirmed_at < now() - make_interval(days => public.produce_ask_days(i.crop_id, i.goods_code)),
    'shown', i.status = 'LIVE' AND i.stock_base > 0 AND i.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(i.crop_id, i.goods_code)),
    'score', public.produce_score(i.farmer_id, i.id))
    FROM public.produce_units u WHERE u.code = i.unit_code
$function$;

-- ================================================================ the farmer sells
/* What can be sold and in which measures, his own crops, and the places he can sell from. */
CREATE OR REPLACE FUNCTION public.produce_catalogue()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
BEGIN
  RETURN jsonb_build_object(
    'currency', v_pol ->> 'currency', 'max_kg_per_unit', (v_pol ->> 'max_kg_per_unit')::numeric, 'horizon_days', (v_pol ->> 'horizon_days')::integer,
    -- how the mandi feed writes "quintal"; a rate in any other unit is not compared
    'mandi_quintal_names', coalesce(v_pol -> 'mandi_quintal_names', '[]'::jsonb),
    'units', (SELECT jsonb_agg(jsonb_build_object('code', u.code, 'label_en', u.label_en, 'base', u.base, 'base_per_unit', u.base_per_unit, 'common', u.is_common) ORDER BY u.sort_order)
                FROM public.produce_units u WHERE u.is_active),
    'crops', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'group', r.group_key, 'units', to_jsonb(r.units)) ORDER BY g.display_order, c.display_order, c.value)
                FROM public.crops c JOIN public.crop_groups g ON g.id = c.crop_group_id
                CROSS JOIN LATERAL public.produce_rule(c.id) r WHERE c.is_active AND (r.can_sell OR public.produce_goods_count(c.id) > 0)), '[]'::jsonb),
    'goods', coalesce((SELECT jsonb_agg(public.produce_goods_card(x.code) || jsonb_build_object('crop_id', x.crop_id, 'group', x.group_key, 'units', to_jsonb(x.units), 'hints', x.hints, 'feed_names', to_jsonb(x.feed_names)) ORDER BY x.sort_order, x.code)
                FROM (SELECT g.code, r.crop_id, r.group_key, r.units, g.hints, g.feed_names, g.sort_order FROM public.produce_goods g CROSS JOIN LATERAL public.produce_goods_rule(NULL, g.code) r WHERE g.is_active) x), '[]'::jsonb),
    'mine', coalesce((SELECT jsonb_agg(jsonb_build_object('crop_id', m.crop_id, 'land_id', m.land_id, 'land_name', m.land_name, 'harvested', m.harvested) ORDER BY m.harvested DESC, m.at DESC)
                FROM (SELECT DISTINCT ON (s.crop_id) s.crop_id, s.land_id, l.name AS land_name, s.status <> 'open' AS harvested, coalesce(s.harvest_date, s.sowing_date, s.created_at::date) AS at
                        FROM public.land_crop_season s
                        JOIN public.lands l ON l.id = s.land_id AND l.farmer_id = v_farmer AND l.deleted_at IS NULL
                        CROSS JOIN LATERAL public.produce_rule(s.crop_id) r
                       WHERE s.farmer_id = v_farmer AND (r.can_sell OR public.produce_goods_count(s.crop_id) > 0)
                         AND (s.status = 'open' OR (s.harvest_confirmed AND s.harvest_date > public.farm_services_today() - (v_pol ->> 'harvested_days')::integer))
                       ORDER BY s.crop_id, (s.status = 'open'), s.harvest_date DESC NULLS LAST) m), '[]'::jsonb),
    'places', coalesce((SELECT jsonb_agg(jsonb_build_object('land_id', l.id, 'land_name', l.name, 'village', public.produce_land_place(l.id)) ORDER BY l.created_at)
                FROM public.lands l WHERE l.farmer_id = v_farmer AND l.deleted_at IS NULL AND coalesce(l.is_active, true)
                 AND l.center_lat IS NOT NULL AND l.center_lon IS NOT NULL AND public.produce_land_place(l.id) IS NOT NULL), '[]'::jsonb));
END
$function$;

/* Puts goods on sale. The id is made on the phone, so a tap sent twice makes one item. */
CREATE OR REPLACE FUNCTION public.produce_item_add(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
  v_unit   public.produce_units%ROWTYPE;
  v_rule   record;
  i        public.produce_items%ROWTYPE;
  l        record;
  v        record;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('produce_sale:' || v_farmer::text, 0));
  BEGIN
    i.id := (p ->> 'id')::uuid; i.crop_id := nullif(p ->> 'crop_id', '')::uuid; i.land_id := nullif(p ->> 'land_id', '')::uuid;
    i.village_id := nullif(p ->> 'village_id', '')::uuid; i.ready_on := (p ->> 'ready_on')::date;
    i.sells_loose := coalesce((p ->> 'sells_loose')::boolean, false); i.pickup := coalesce((p ->> 'pickup')::boolean, false); i.delivery := coalesce((p ->> 'delivery')::boolean, false);
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END;
  i.goods_code := nullif(p ->> 'goods_code', '');
  IF i.id IS NULL OR NOT (i.pickup OR i.delivery) THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  IF EXISTS (SELECT 1 FROM public.produce_items x WHERE x.id = i.id) THEN
    IF EXISTS (SELECT 1 FROM public.produce_items x WHERE x.id = i.id AND x.farmer_id = v_farmer) THEN RETURN public.produce_my_sale(); END IF;
    RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END IF;

  SELECT * INTO v_rule FROM public.produce_goods_rule(i.crop_id, i.goods_code);
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_CROP_NOT_ALLOWED'; END IF;
  i.crop_id := v_rule.crop_id;
  SELECT * INTO v_unit FROM public.produce_units u WHERE u.code = p ->> 'unit_code' AND u.is_active;
  IF NOT FOUND OR NOT (v_unit.is_common OR v_unit.code = ANY (v_rule.units)) THEN RAISE EXCEPTION 'SALE_UNIT_INVALID'; END IF;
  i.base_per_unit := coalesce(v_unit.base_per_unit, public.produce_number(p ->> 'kg_per_unit', (v_pol ->> 'max_kg_per_unit')::numeric, 'SALE_WEIGHT_INVALID'));
  i.stock_base := round(public.produce_number(p ->> 'quantity', (v_pol ->> 'max_base_quantity')::numeric, 'SALE_QUANTITY_INVALID') * i.base_per_unit, 3);
  IF i.stock_base > (v_pol ->> 'max_base_quantity')::numeric OR (v_unit.base NOT IN ('KG', 'LITRE') AND i.stock_base <> trunc(i.stock_base)) THEN RAISE EXCEPTION 'SALE_QUANTITY_INVALID'; END IF;
  i.price := public.produce_number(p ->> 'price', (v_pol ->> 'max_price')::numeric, 'SALE_PRICE_INVALID', 2);
  -- loose only when there is something smaller than the unit, and its price does not round to nothing
  i.sells_loose := i.sells_loose AND i.base_per_unit > 1 AND round(i.price / i.base_per_unit, 2) > 0;
  IF i.ready_on IS NULL OR i.ready_on < public.farm_services_today() OR i.ready_on > public.farm_services_today() + (v_pol ->> 'horizon_days')::integer THEN RAISE EXCEPTION 'SALE_DATE_INVALID'; END IF;

  -- where from: the land he chose, else a village he chose
  IF i.land_id IS NOT NULL THEN
    SELECT x.village_id, x.center_lat, x.center_lon, public.produce_land_place(x.id) AS place INTO l
      FROM public.lands x WHERE x.id = i.land_id AND x.farmer_id = v_farmer AND x.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'SALE_PLACE_NEEDED'; END IF;
    IF i.village_id IS NULL THEN i.village_id := l.village_id; END IF;
    i.place_name := l.place; i.lat := round(l.center_lat, 2); i.lon := round(l.center_lon, 2);
  END IF;
  IF i.village_id IS NOT NULL THEN
    SELECT x.name, x.center_lat, x.center_lon INTO v FROM public.villages x WHERE x.id = i.village_id;
    IF FOUND THEN i.place_name := v.name; i.lat := coalesce(v.center_lat, i.lat); i.lon := coalesce(v.center_lon, i.lon); END IF;
  END IF;
  IF i.place_name IS NULL OR i.lat IS NULL OR i.lon IS NULL THEN RAISE EXCEPTION 'SALE_PLACE_NEEDED'; END IF;

  IF (SELECT count(*) FROM public.produce_items x WHERE x.farmer_id = v_farmer AND x.status <> 'ENDED') >= (v_pol ->> 'max_live_items')::integer
     OR (SELECT count(*) FROM public.produce_items x WHERE x.farmer_id = v_farmer AND x.created_at > now() - interval '1 day') >= (v_pol ->> 'max_new_items_per_day')::integer THEN
    RAISE EXCEPTION 'SALE_LIMIT_REACHED';
  END IF;
  INSERT INTO public.produce_items (id, farmer_id, tenant_id, crop_id, goods_code, land_id, village_id, place_name, lat, lon, unit_code, base_per_unit, stock_base, price, currency, sells_loose, ready_on, pickup, delivery)
  VALUES (i.id, v_farmer, (SELECT f.tenant_id FROM public.farmers f WHERE f.id = v_farmer), i.crop_id, i.goods_code, i.land_id, i.village_id, left(i.place_name, 120), i.lat, i.lon, v_unit.code, i.base_per_unit, i.stock_base, i.price,
          v_pol ->> 'currency', i.sells_loose, i.ready_on, i.pickup, i.delivery);
  RETURN public.produce_my_sale();
END
$function$;

/* Changes one thing on his own goods: STILL_HERE, STOCK, PRICE, PAUSE, RESUME, END, and once GOODS (which of the crop's goods it is). A running order keeps its price. */
CREATE OR REPLACE FUNCTION public.produce_item_change(p_item_id uuid, p_change text, p_value text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
  i        public.produce_items%ROWTYPE;
  v_base   text;
BEGIN
  SELECT * INTO i FROM public.produce_items WHERE id = p_item_id AND farmer_id = v_farmer AND status <> 'ENDED' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_ITEM_NOT_FOUND'; END IF;
  SELECT u.base INTO v_base FROM public.produce_units u WHERE u.code = i.unit_code;
  CASE p_change
    WHEN 'STILL_HERE' THEN i.confirmed_at := now();
    WHEN 'STOCK' THEN
      IF btrim(coalesce(p_value, '')) ~ '^0+(\.0*)?$' THEN i.stock_base := 0;
      ELSE i.stock_base := round(public.produce_number(p_value, (v_pol ->> 'max_base_quantity')::numeric, 'SALE_QUANTITY_INVALID') * i.base_per_unit, 3);
      END IF;
      IF i.stock_base > (v_pol ->> 'max_base_quantity')::numeric OR (v_base NOT IN ('KG', 'LITRE') AND i.stock_base <> trunc(i.stock_base)) THEN RAISE EXCEPTION 'SALE_QUANTITY_INVALID'; END IF;
      i.confirmed_at := now();
    WHEN 'PRICE' THEN
      i.price := public.produce_number(p_value, (v_pol ->> 'max_price')::numeric, 'SALE_PRICE_INVALID', 2);
      i.sells_loose := i.sells_loose AND round(i.price / i.base_per_unit, 2) > 0; i.confirmed_at := now();
    WHEN 'GOODS' THEN
      IF i.goods_code IS NOT NULL OR p_value IS NULL OR NOT EXISTS (SELECT 1 FROM public.produce_goods_rule(i.crop_id, p_value)) THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
      i.goods_code := p_value;
      UPDATE public.produce_orders SET goods_code = p_value WHERE item_id = i.id AND goods_code IS NULL;
    WHEN 'PAUSE'  THEN i.status := 'PAUSED';
    WHEN 'RESUME' THEN i.status := 'LIVE'; i.confirmed_at := now();
    WHEN 'END'    THEN
      IF EXISTS (SELECT 1 FROM public.produce_orders o WHERE o.item_id = i.id AND o.status = 'ACCEPTED') THEN RAISE EXCEPTION 'SALE_ORDER_RUNNING'; END IF;
      i.status := 'ENDED';
    ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END CASE;
  UPDATE public.produce_items SET goods_code = i.goods_code, status = i.status, stock_base = i.stock_base, price = i.price, sells_loose = i.sells_loose, confirmed_at = i.confirmed_at, updated_at = now() WHERE id = i.id;
  RETURN public.produce_my_sale();
END
$function$;

-- ================================================================ the customer buys
/* Goods inside the customer's saved area. Village and whole kilometres only; no farmer is named. */
CREATE OR REPLACE FUNCTION public.produce_near()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me    uuid  := public.produce_customer();
  v_pol   jsonb := public.produce_policy();
  v_reach record;
BEGIN
  SELECT r.radius_km, v.center_lat AS lat, v.center_lon AS lon INTO v_reach
    FROM public.account_reach_settings r JOIN public.villages v ON v.id = r.base_village_id
   WHERE r.account_id = v_me AND r.role = 'CUSTOMER' AND v.center_lat IS NOT NULL AND v.center_lon IS NOT NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('is_set', false, 'items', '[]'::jsonb); END IF;
  -- his own goods come apart: he sees that they are shown, and cannot order them
  RETURN (
    WITH near AS (
      SELECT x.farmer_id = v_me AS own, x.d, x.created_at, jsonb_build_object(
             'id', x.id, 'crop_id', x.crop_id, 'goods', public.produce_goods_card(x.goods_code), 'group', coalesce((SELECT g.group_key FROM public.produce_goods g WHERE g.code = x.goods_code), (SELECT r.group_key FROM public.produce_rule(x.crop_id) r)), 'unit_code', x.unit_code, 'base', u.base, 'base_per_unit', x.base_per_unit,
             'left', floor(x.stock_base / x.base_per_unit * 100) / 100, 'stock_base', x.stock_base, 'price', x.price, 'currency', x.currency, 'sells_loose', x.sells_loose, 'ready_on', x.ready_on,
             'pickup', x.pickup, 'delivery', x.delivery, 'place', x.place_name, 'distance_km', greatest(1, ceil(x.d))::integer,
             'score', public.produce_score(x.farmer_id, x.id), 'farmer_score', public.produce_score(x.farmer_id)) AS card
        FROM (SELECT i.*, public.geo_distance_km(i.lat, i.lon, v_reach.lat, v_reach.lon) AS d
                FROM public.produce_items i
                JOIN public.farmers f  ON f.id = i.farmer_id AND f.is_active
                JOIN public.accounts a ON a.id = i.farmer_id AND a.status = 'ACTIVE'
               WHERE i.status = 'LIVE'
                 AND i.lat BETWEEN v_reach.lat - v_reach.radius_km / 110.0 AND v_reach.lat + v_reach.radius_km / 110.0
                 AND public.geo_distance_km(i.lat, i.lon, v_reach.lat, v_reach.lon) <= v_reach.radius_km
                 -- something that can be ordered is left: one unit, or anything at all when sold loose
                 AND i.stock_base >= CASE WHEN i.sells_loose THEN 1 ELSE i.base_per_unit END
                 AND i.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(i.crop_id, i.goods_code))
               ORDER BY d LIMIT (v_pol ->> 'list_limit')::integer) x
        JOIN public.produce_units u ON u.code = x.unit_code)
    SELECT jsonb_build_object('is_set', true, 'horizon_days', (v_pol ->> 'horizon_days')::integer,
      'items', coalesce((SELECT jsonb_agg(n.card ORDER BY n.d, n.created_at DESC) FROM near n WHERE NOT n.own), '[]'::jsonb),
      'mine',  coalesce((SELECT jsonb_agg(n.card ORDER BY n.d, n.created_at DESC) FROM near n WHERE n.own), '[]'::jsonb)));
END
$function$;

/* Asks the farmer for goods: {id, item_id, loose, quantity, way, needed_on, seen_price}. The price is the server's. */
CREATE OR REPLACE FUNCTION public.produce_order_create(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me    uuid  := public.produce_customer();
  v_pol   jsonb := public.produce_policy();
  i       public.produce_items%ROWTYPE;
  o       public.produce_orders%ROWTYPE;
  v_reach record;
  v_loose boolean;
  v_base  text;
  v_km    numeric;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('produce_buy:' || v_me::text, 0));
  BEGIN
    o.id := (p ->> 'id')::uuid; o.item_id := (p ->> 'item_id')::uuid; o.needed_on := (p ->> 'needed_on')::date; v_loose := coalesce((p ->> 'loose')::boolean, false);
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END;
  IF o.id IS NULL OR o.item_id IS NULL OR o.needed_on IS NULL OR coalesce(p ->> 'way', '') NOT IN ('PICKUP', 'DELIVERY') THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  o.way := p ->> 'way';
  IF EXISTS (SELECT 1 FROM public.produce_orders x WHERE x.id = o.id) THEN
    IF EXISTS (SELECT 1 FROM public.produce_orders x WHERE x.id = o.id AND x.customer_id = v_me) THEN RETURN public.produce_my_orders(); END IF;
    RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END IF;

  SELECT r.radius_km, v.name, v.center_lat AS lat, v.center_lon AS lon INTO v_reach
    FROM public.account_reach_settings r JOIN public.villages v ON v.id = r.base_village_id WHERE r.account_id = v_me AND r.role = 'CUSTOMER';
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_AREA_NEEDED'; END IF;
  SELECT x.* INTO i FROM public.produce_items x
    JOIN public.farmers f ON f.id = x.farmer_id AND f.is_active JOIN public.accounts a ON a.id = x.farmer_id AND a.status = 'ACTIVE'
   WHERE x.id = o.item_id AND x.status = 'LIVE' AND x.farmer_id <> v_me
     AND x.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(x.crop_id, x.goods_code));
  v_km := public.geo_distance_km(i.lat, i.lon, v_reach.lat, v_reach.lon);
  -- goods outside his area answer the same as goods that do not exist
  IF i.id IS NULL OR v_km IS NULL OR v_km > v_reach.radius_km THEN RAISE EXCEPTION 'SALE_ITEM_NOT_FOUND'; END IF;
  IF (o.way = 'PICKUP' AND NOT i.pickup) OR (o.way = 'DELIVERY' AND NOT i.delivery) OR (v_loose AND NOT i.sells_loose) THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  IF o.needed_on < greatest(i.ready_on, public.farm_services_today()) OR o.needed_on > public.farm_services_today() + (v_pol ->> 'horizon_days')::integer THEN RAISE EXCEPTION 'SALE_DATE_INVALID'; END IF;

  SELECT u.base INTO v_base FROM public.produce_units u WHERE u.code = i.unit_code;
  o.quantity := public.produce_number(p ->> 'quantity', (v_pol ->> 'max_base_quantity')::numeric, 'SALE_QUANTITY_INVALID');
  IF v_loose THEN
    SELECT u.code INTO o.unit_code FROM public.produce_units u WHERE u.base = v_base AND u.base_per_unit = 1 AND u.is_active ORDER BY u.sort_order LIMIT 1;
    o.base_quantity := o.quantity; o.unit_price := round(i.price / i.base_per_unit, 2);
  ELSE
    o.unit_code := i.unit_code; o.base_quantity := round(o.quantity * i.base_per_unit, 3); o.unit_price := i.price;
  END IF;
  -- whole crates, sacks, dozens and bunches; only kilos and litres may be half
  IF o.quantity <> trunc(o.quantity) AND NOT (v_base IN ('KG', 'LITRE') AND (v_loose OR i.unit_code IN (SELECT u.code FROM public.produce_units u WHERE u.base IN ('KG', 'LITRE') AND u.base_per_unit IS NOT NULL))) THEN RAISE EXCEPTION 'SALE_QUANTITY_INVALID'; END IF;
  IF o.base_quantity > i.stock_base THEN RAISE EXCEPTION 'SALE_STOCK_SHORT'; END IF;
  -- he agreed to the price on his screen; if the farmer changed it meanwhile, he is asked again
  IF p ? 'seen_price' AND public.produce_number(p ->> 'seen_price', 9999999999, 'SALE_INPUT_INVALID', 2) <> round(o.unit_price, 2) THEN RAISE EXCEPTION 'SALE_PRICE_CHANGED'; END IF;
  o.amount := round(o.quantity * o.unit_price, 2);
  IF o.amount <= 0 THEN RAISE EXCEPTION 'SALE_QUANTITY_INVALID'; END IF;

  IF (SELECT count(*) FROM public.produce_orders x WHERE x.customer_id = v_me AND (x.status = 'ACCEPTED' OR (x.status = 'ASKED' AND x.created_at > now() - make_interval(hours => (v_pol ->> 'answer_hours')::integer)))) >= (v_pol ->> 'max_open_orders')::integer
     OR (SELECT count(*) FROM public.produce_orders x WHERE x.customer_id = v_me AND x.created_at > now() - interval '1 day') >= (v_pol ->> 'max_orders_per_day')::integer
     OR EXISTS (SELECT 1 FROM public.produce_orders x WHERE x.customer_id = v_me AND x.item_id = i.id AND x.status = 'ASKED' AND x.created_at > now() - make_interval(hours => (v_pol ->> 'answer_hours')::integer)) THEN
    RAISE EXCEPTION 'SALE_LIMIT_REACHED';
  END IF;
  INSERT INTO public.produce_orders (id, item_id, farmer_id, customer_id, crop_id, goods_code, unit_code, quantity, base_quantity, unit_price, amount, currency, way, needed_on, customer_place, distance_km)
  VALUES (o.id, i.id, i.farmer_id, v_me, i.crop_id, i.goods_code, o.unit_code, o.quantity, o.base_quantity, o.unit_price, o.amount, i.currency, o.way, o.needed_on, v_reach.name, greatest(1, ceil(v_km))::integer);
  RETURN public.produce_my_orders();
END
$function$;

-- ================================================================ the account book names the goods
/* The account between two days: totals, by kind, by field, the lines, jobs whose price is not known, and money to come. */
CREATE OR REPLACE FUNCTION public.farm_account_book(p_from date, p_to date)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me  record;
  v_pol jsonb := public.farm_account_policy();
BEGIN
  SELECT * INTO v_me FROM public.farm_account_farmer();
  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN RAISE EXCEPTION 'ACCOUNT_DATE_INVALID'; END IF;
  PERFORM public.farm_account_sync(v_me.farmer_id, v_me.tenant_id);
  RETURN (
    WITH t AS (SELECT x.* FROM public.financial_transactions x
                WHERE x.farmer_id = v_me.farmer_id AND x.voided_at IS NULL AND x.currency = v_pol ->> 'currency' AND x.transaction_date BETWEEN p_from AND p_to)
    SELECT jsonb_build_object(
      'currency', v_pol ->> 'currency', 'from', p_from, 'to', p_to,
      'income',  (SELECT coalesce(sum(amount), 0) FROM t WHERE transaction_type = 'income'),
      'expense', (SELECT coalesce(sum(amount), 0) FROM t WHERE transaction_type = 'expense'),
      'kinds', coalesce((SELECT jsonb_agg(jsonb_build_object('type', k.transaction_type, 'category', k.category, 'amount', k.amount) ORDER BY k.amount DESC)
                           FROM (SELECT transaction_type, category, sum(amount) AS amount FROM t GROUP BY 1, 2) k), '[]'::jsonb),
      'lands', coalesce((SELECT jsonb_agg(jsonb_build_object('land_id', g.land_id, 'name', l.name, 'income', g.income, 'expense', g.expense) ORDER BY l.name NULLS LAST)
                           FROM (SELECT land_id, coalesce(sum(amount) FILTER (WHERE transaction_type = 'income'), 0) AS income, coalesce(sum(amount) FILTER (WHERE transaction_type = 'expense'), 0) AS expense FROM t GROUP BY 1) g
                           LEFT JOIN public.lands l ON l.id = g.land_id AND l.farmer_id = v_me.farmer_id), '[]'::jsonb),
      'entries', coalesce((SELECT jsonb_agg(e.line ORDER BY e.d DESC, e.c DESC)
                           FROM (SELECT t.transaction_date AS d, t.created_at AS c, jsonb_build_object('id', t.id, 'type', t.transaction_type, 'category', t.category, 'amount', t.amount, 'date', t.transaction_date,
                                          'land_id', t.land_id, 'crop_name', t.crop_name, 'note', t.description, 'payment_method', t.payment_method, 'entry_source', t.entry_source, 'source_kind', t.source_kind,
                                          'service_code', r.category_code, 'service_family', r.family_code,
                                          'goods', (SELECT public.produce_goods_card(o.goods_code) FROM public.produce_orders o WHERE t.source_kind = 'PRODUCE_ORDER' AND o.id = t.source_id AND o.farmer_id = v_me.farmer_id)) AS line
                                   FROM t LEFT JOIN public.service_requests r ON t.source_kind = 'SERVICE_REQUEST' AND r.id = t.source_id AND r.farmer_id = v_me.farmer_id
                                  ORDER BY t.transaction_date DESC, t.created_at DESC LIMIT (v_pol ->> 'entries_shown')::integer) e), '[]'::jsonb),
      'unpriced', coalesce((SELECT jsonb_agg(jsonb_build_object('request_id', r.id, 'family_code', r.family_code, 'category_code', r.category_code, 'date', coalesce(r.agreed_date, r.done_at::date), 'land_id', r.land_id, 'provider', sp.public_name) ORDER BY r.done_at DESC)
                           FROM public.service_requests r LEFT JOIN public.service_provider_profiles sp ON sp.account_id = r.provider_account_id
                          WHERE r.farmer_id = v_me.farmer_id AND r.status = 'DONE' AND public.farm_account_service_amount(r) IS NULL
                            AND NOT EXISTS (SELECT 1 FROM public.financial_transactions x WHERE x.farmer_id = v_me.farmer_id AND x.source_kind = 'SERVICE_REQUEST' AND x.source_id = r.id)), '[]'::jsonb),
      'to_come', (SELECT coalesce(sum(o.amount), 0) FROM public.produce_orders o WHERE o.farmer_id = v_me.farmer_id AND o.status = 'ACCEPTED' AND o.farmer_given_at IS NOT NULL AND o.farmer_paid_at IS NULL)));
END
$function$;

-- ================================================================ who may call what
DO $do$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
              'produce_goods_rule','produce_goods_count','produce_goods_card','produce_ask_days','produce_order_card','produce_item_card',
              'produce_catalogue','produce_item_add','produce_item_change','produce_near','produce_order_create','farm_account_book')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
    IF f.proname IN ('produce_catalogue','produce_item_add','produce_item_change','produce_near','produce_order_create','farm_account_book') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', f.sig);
    END IF;
  END LOOP;
END
$do$;
NOTIFY pgrst, 'reload schema';
