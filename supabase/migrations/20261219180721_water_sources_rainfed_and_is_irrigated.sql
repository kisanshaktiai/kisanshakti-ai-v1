-- Adds the "Rainfed" option to the water source master and a flag saying whether each
-- source means the field is irrigated. Additive and safe to run twice.
-- Applied to the shared database on 2026-12-19 as version 20261219180721.
-- Rollback: UPDATE public.water_sources SET is_active = false WHERE value = 'rainfed';

ALTER TABLE public.water_sources ADD COLUMN IF NOT EXISTS is_irrigated boolean;

COMMENT ON COLUMN public.water_sources.is_irrigated IS
  'true = a field with this water source can be irrigated; false = the crop depends only on rainfall (rainfed).';

UPDATE public.water_sources SET is_irrigated = true
 WHERE value IN ('well','borewell','river','canal','lift_irrigation','farm_pond','rainwater_harvesting')
   AND is_irrigated IS NULL;

INSERT INTO public.water_sources
 (value,label,description,is_active,is_irrigated,label_hi,label_mr,label_pa,label_ta,label_te,
  label_bn,label_gu,label_kn,label_ml,label_or,label_as,label_ur,label_sa)
VALUES ('rainfed','Rainfed (no irrigation)',
 'The crop depends only on rainfall. The field has no irrigation water source.',true,false,
 'वर्षा आधारित (सिंचाई नहीं)','कोरडवाहू (फक्त पावसावर)','ਬਰਾਨੀ (ਸਿੰਚਾਈ ਨਹੀਂ)',
 'மானாவாரி (பாசனம் இல்லை)','వర్షాధారం (సాగునీరు లేదు)','বৃষ্টিনির্ভর (সেচ নেই)',
 'વરસાદ આધારિત (સિંચાઈ નથી)','ಮಳೆಯಾಶ್ರಿತ (ನೀರಾವರಿ ಇಲ್ಲ)',
 'മഴയെ ആശ്രയിച്ചുള്ള കൃഷി (ജലസേചനമില്ല)','ବର୍ଷା ନିର୍ଭର (ଜଳସେଚନ ନାହିଁ)',
 'বৰষুণ নিৰ্ভৰ (জলসিঞ্চন নাই)','بارانی (آبپاشی نہیں)','वर्षाश्रितम् (सिञ्चनं नास्ति)')
ON CONFLICT (value) DO NOTHING;
