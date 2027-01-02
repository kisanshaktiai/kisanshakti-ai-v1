-- The farmer opens his sale at a place and a time; a booking is fixed at once; both sides accept the rules first.
-- Target: shared project qfklkkzxemsbeniyugiz. Runs once or again with the same result. Deletes nothing.
-- Needs 20270101090000_farm_produce_goods.sql (live).
--
-- Farmer
--   * produce_stalls: one row per farmer, where he sells (village, a landmark, a point on the map), on which weekdays, from when to when,
--     and whether the sale is open. Customers see goods only while the sale is open.
-- Customer
--   * A booking is ACCEPTED at once: the stock is kept aside, it gets a token number for that farmer and day, and both see name and number.
--     It can be made for a day on which the farmer sells, until his closing time of that day.
--   * New customers may have only a few bookings open at once, until the first one is complete.
-- Both
--   * market_terms holds the rules and the agreement in each language; account_agreements keeps who agreed to which version, in which
--     language, when and with which device. Neither can be changed afterwards. A new version is asked again.
--   * "Did not come" (the farmer says it after the closing time) gives the stock back. Who breaks bookings on miss_limit different days
--     within miss_window_days rests for miss_rest_days: a customer cannot book, a farmer's goods are not shown.
--   * A booking nobody said anything about is closed no_word_days after its day.
--   * A problem can be reported, and the other person blocked, on any booking the two had.
-- Orders that were already waiting for the farmer's yes keep working as before.
-- An app version from before this change cannot open the sale, so its goods are not shown until the farmer uses the new version.

-- ================================================================ limits (numbers already set by hand stay)
UPDATE public.system_config
   SET config_value = '{"booking_days": 14, "first_deals": 3, "new_open_orders": 2, "new_orders_per_day": 4, "miss_limit": 2, "miss_window_days": 30, "miss_rest_days": 15, "no_word_days": 7, "pin_max_km": 25, "reports_per_day": 10, "terms_needed": true, "terms_version": 1, "help_phone": null, "help_email": null, "fraud_phone": "1930"}'::jsonb || config_value
 WHERE config_key = 'produce_market_policy';

-- ================================================================ the sale of a farmer
CREATE TABLE IF NOT EXISTS public.produce_stalls (
  farmer_id   uuid PRIMARY KEY REFERENCES public.farmers(id),
  is_open     boolean NOT NULL DEFAULT false,
  land_id     uuid REFERENCES public.lands(id),
  village_id  uuid REFERENCES public.villages(id),
  place_name  text NOT NULL CHECK (char_length(place_name) BETWEEN 1 AND 120),
  spot        text CHECK (spot IS NULL OR char_length(spot) BETWEEN 1 AND 80),
  lat         numeric NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon         numeric NOT NULL CHECK (lon BETWEEN -180 AND 180),
  has_pin     boolean NOT NULL DEFAULT false,
  weekdays    smallint[] NOT NULL CHECK (cardinality(weekdays) BETWEEN 1 AND 7 AND weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  start_time  time NOT NULL,
  end_time    time NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now(),
  rest_until  date,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT produce_stalls_time_order CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS produce_stalls_place_idx ON public.produce_stalls (lat, lon) WHERE is_open;
COMMENT ON TABLE  public.produce_stalls IS 'Where and when a farmer sells to customers. Goods are shown and booked only while is_open.';
COMMENT ON COLUMN public.produce_stalls.weekdays IS '0 = Sunday ... 6 = Saturday.';
COMMENT ON COLUMN public.produce_stalls.has_pin IS 'lat and lon are the point the farmer set on the spot; otherwise the land or the village.';
COMMENT ON COLUMN public.produce_stalls.changed_at IS 'When place, days or time last changed; customers who booked earlier are told.';
COMMENT ON COLUMN public.produce_stalls.rest_until IS 'His goods are not shown up to and including this day (too many bookings he could not keep).';

ALTER TABLE public.produce_orders ADD COLUMN IF NOT EXISTS token_no     integer CHECK (token_no IS NULL OR token_no > 0);
ALTER TABLE public.produce_orders ADD COLUMN IF NOT EXISTS close_reason text CHECK (close_reason IS NULL OR close_reason IN ('NOT_CAME', 'FARMER_CANNOT', 'NO_WORD'));
CREATE UNIQUE INDEX IF NOT EXISTS produce_orders_token_key ON public.produce_orders (farmer_id, needed_on, token_no) WHERE token_no IS NOT NULL;
COMMENT ON COLUMN public.produce_orders.token_no IS 'Counts the bookings of one farmer for one day.';

-- ================================================================ rules, agreements, problems, blocks
CREATE TABLE IF NOT EXISTS public.market_terms (
  kind       text NOT NULL CHECK (kind IN ('FARMER', 'CUSTOMER', 'CONTACT')),
  version    integer NOT NULL CHECK (version > 0),
  language   text NOT NULL CHECK (language ~ '^[a-z]{2,3}$'),
  body       jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, version, language)
);
COMMENT ON TABLE public.market_terms IS 'FARMER and CUSTOMER: rules and agreement of the produce sale. CONTACT: permission to show name, number and place. The version in use is produce_market_policy.terms_version; for a change add rows with the next version, then raise that number.';

CREATE TABLE IF NOT EXISTS public.account_agreements (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id  uuid NOT NULL,
  role        text NOT NULL CHECK (role IN ('FARMER', 'CUSTOMER')),
  kind        text NOT NULL CHECK (kind IN ('TERMS', 'CONTACT')),
  agreed      boolean NOT NULL,
  version     integer NOT NULL,
  language    text NOT NULL,
  text_sha256 text NOT NULL,
  device      text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS account_agreements_last_idx ON public.account_agreements (account_id, role, kind, created_at DESC);
COMMENT ON TABLE public.account_agreements IS 'One line for each time a person agreed, or took the contact permission back. text_sha256 is the fingerprint of market_terms.body as it was shown.';

CREATE TABLE IF NOT EXISTS public.produce_reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    uuid NOT NULL REFERENCES public.produce_orders(id),
  reporter_id uuid NOT NULL REFERENCES public.accounts(id),
  side        text NOT NULL CHECK (side IN ('FARMER', 'CUSTOMER')),
  reason      text NOT NULL CHECK (reason IN ('NOT_THERE', 'GOODS_BAD', 'LESS_WEIGHT', 'PRICE_CHANGED', 'NOT_PAID', 'ASKED_ADVANCE', 'NUMBER_MISUSE', 'BAD_BEHAVIOUR')),
  status      text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ANSWERED')),
  answer      text,
  answered_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, reporter_id, reason)
);
CREATE INDEX IF NOT EXISTS produce_reports_open_idx ON public.produce_reports (created_at) WHERE status = 'OPEN';
COMMENT ON TABLE public.produce_reports IS 'Problems of the produce sale. To be answered within 48 hours: write answer, answered_at and status ANSWERED; the person who reported reads the answer on the order.';

CREATE TABLE IF NOT EXISTS public.account_blocks (
  account_id uuid NOT NULL REFERENCES public.accounts(id),
  blocked_id uuid NOT NULL REFERENCES public.accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  lifted_at  timestamptz,
  PRIMARY KEY (account_id, blocked_id),
  CONSTRAINT account_blocks_two_people CHECK (account_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS account_blocks_other_idx ON public.account_blocks (blocked_id);

-- Closed: only the functions below touch these tables.
ALTER TABLE public.produce_stalls     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_terms       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produce_reports    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_blocks     ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.produce_stalls, public.market_terms, public.account_agreements, public.produce_reports, public.account_blocks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.produce_stalls, public.produce_reports, public.account_blocks TO service_role;
GRANT SELECT, INSERT ON public.market_terms, public.account_agreements TO service_role;

/* What was agreed stays as it was: an agreement is never changed, and a text somebody agreed to neither. */
CREATE OR REPLACE FUNCTION public.market_terms_keep()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'account_agreements' THEN RAISE EXCEPTION 'AGREEMENT_IS_FINAL'; END IF;
  IF EXISTS (SELECT 1 FROM public.account_agreements a WHERE a.version = OLD.version AND a.language = OLD.language
                AND CASE WHEN a.kind = 'CONTACT' THEN 'CONTACT' ELSE a.role END = OLD.kind) THEN
    RAISE EXCEPTION 'TERMS_ALREADY_AGREED';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$function$;
DROP TRIGGER IF EXISTS account_agreements_keep ON public.account_agreements;
CREATE TRIGGER account_agreements_keep BEFORE UPDATE OR DELETE ON public.account_agreements FOR EACH ROW EXECUTE FUNCTION public.market_terms_keep();
DROP TRIGGER IF EXISTS market_terms_keep ON public.market_terms;
CREATE TRIGGER market_terms_keep BEFORE UPDATE OR DELETE ON public.market_terms FOR EACH ROW EXECUTE FUNCTION public.market_terms_keep();

INSERT INTO public.market_terms (kind, version, language, body) VALUES
  ('FARMER', 1, 'mr', '{"lead": "आम्ही फक्त ओळख करून देतो", "sub": "माल तुम्ही विकता. पैसे थेट तुम्हाला मिळतात.", "rules": [{"icon": "goods", "text": "माझ्याकडे असलेलाच माल दाखवेन"}, {"icon": "scale", "text": "ग्राहकासमोर वजन करेन"}, {"icon": "price", "text": "बुकिंगचा दर बदलणार नाही"}, {"icon": "clock", "text": "माल कमी पडला तर लगेच कळवेन"}, {"icon": "spray", "text": "फवारणीनंतरचे दिवस पाळेन", "sub": "औषधाच्या लेबलवर दिलेले"}], "clauses": [{"title": "आमचे काम", "text": "शेतकरी आणि ग्राहक यांची ओळख व्हावी, माल बुक करता यावा आणि त्याची नोंद राहावी यासाठी आम्ही ॲप देतो. आम्ही माल विकत घेत नाही, विकत नाही, साठवत नाही, तपासत नाही आणि पोहोचवत नाही. मालाचे पैसे आम्ही घेत नाही आणि आमच्याकडे ठेवत नाही."}, {"title": "तुमचा व्यवहार", "text": "प्रत्येक व्यवहार फक्त शेतकरी आणि ग्राहक यांच्यातील आहे. शेतकरी विक्रेता आहे आणि ग्राहक खरेदीदार आहे."}, {"title": "कोण वापरू शकते", "text": "तुमचे वय 18 वर्षे किंवा त्याहून जास्त आहे. तुमचे नाव आणि मोबाईल नंबर खरा आणि स्वतःचा आहे. घरातील कोणी तुमच्यासाठी ॲप वापरत असेल, तर त्याची जबाबदारी तुमची आहे."}, {"title": "शेतकऱ्याचे वचन", "text": "मी माझ्याकडे खरोखर असलेला स्वतःचाच माल दाखवेन. मालाची खरी माहिती देईन, ग्राहकासमोर वजन करेन आणि बुकिंगचा दर पाळेन. फवारणीनंतर लेबलवर दिलेले दिवस पाळेन. माझ्या मालासाठी कायद्याने परवाना लागत असेल तर तो घेईन."}, {"title": "ग्राहकाचे वचन", "text": "मी गरजेपुरताच माल बुक करेन, वेळेवर येईन, माल पाहूनच घेईन आणि ठरलेले पैसे देईन."}, {"title": "पैसे", "text": "ग्राहक माल पाहिल्यानंतर थेट शेतकऱ्याला पैसे देतो. कोणीही आगाऊ पैसे मागायचे नाहीत. पैसे, OTP, पिन किंवा बँकेची माहिती मागण्यासाठी आम्ही कधीही फोन करत नाही."}, {"title": "भेट", "text": "एकमेकांशी होणारे पहिले 3 व्यवहार समोरासमोर भेटूनच करायचे. सुरक्षित जागा आणि वेळ तुम्ही निवडायची आणि स्वतःची काळजी घ्यायची."}, {"title": "ॲपमधील माहिती", "text": "जमीन व पिकाची नोंद, तारे आणि बाजारभाव ही माहिती तुम्हाला ठरवायला मदत व्हावी म्हणून आहे. मालाचा दर्जा, वजन किंवा दर याची ती आमची हमी नाही."}, {"title": "खाजगी माहिती", "text": "बुकिंग झाल्यावर शेतकरी आणि ग्राहक यांना एकमेकांचे नाव, मोबाईल नंबर आणि भेटण्याचे ठिकाण दिसते. ही माहिती फक्त त्या व्यवहारासाठी वापरायची. ही परवानगी आम्ही वेगळ्या पानावर मागतो."}, {"title": "अडचण आली तर", "text": "आधी एकमेकांशी बोला. प्रश्न सुटला नाही तर ॲपमध्ये तक्रार करा. आमचे तक्रार निवारण अधिकारी 48 तासांत उत्तर देतात आणि ॲपमधील नोंदीच्या आधारे एका महिन्यात प्रश्न सोडवण्याचा प्रयत्न करतात. ग्राहक आयोग, पोलीस किंवा न्यायालयात जाण्याचा तुमचा हक्क कायम राहतो."}, {"title": "खाते थांबवणे", "text": "खोटा माल, वारंवार बुकिंग न पाळणे, फसवणूक, धमकी किंवा नंबरचा गैरवापर झाल्यास आम्ही माल लपवू शकतो किंवा खाते थांबवू शकतो. आम्ही कारण सांगतो आणि तुम्ही पुन्हा तपासणी मागू शकता."}, {"title": "शुल्क", "text": "आज आम्ही दोघांकडूनही कमिशन घेत नाही. शेतकऱ्याचे सदस्यत्व त्याच्या योजनेप्रमाणे चालते. पुढे शुल्क सुरू केले तर आधी कळवू आणि तुमची पुन्हा संमती घेऊ."}, {"title": "आमची जबाबदारी", "text": "ॲप काळजीपूर्वक चालवणे, तुमची माहिती सुरक्षित ठेवणे आणि तक्रारीवर कारवाई करणे ही आमची जबाबदारी आहे. माल, वजन, दर, पैसे, भेट आणि वागणूक याची जबाबदारी शेतकरी आणि ग्राहक यांची आहे. समोरच्या व्यक्तीमुळे झालेल्या नुकसानीस, कायद्याने परवानगी असेल तेवढ्या मर्यादेत, आम्ही जबाबदार नाही."}, {"title": "तुमचे कायदेशीर हक्क", "text": "ग्राहक संरक्षण कायदा किंवा इतर कायद्याने दिलेला तुमचा कोणताही हक्क या कराराने कमी होत नाही."}, {"title": "बदल", "text": "नियम बदलले तर आम्ही नवे नियम दाखवू आणि पुन्हा संमती घेऊ. जुन्या व्यवहारांना तुम्ही तेव्हा मान्य केलेले नियम लागू राहतील."}, {"title": "कायदा", "text": "या कराराला भारतीय कायदा लागू आहे. कायद्याने परवानगी दिलेल्या न्यायालयात किंवा ग्राहक आयोगात दावा करता येतो."}]}'::jsonb),
  ('FARMER', 1, 'hi', '{"lead": "हम सिर्फ़ पहचान कराते हैं", "sub": "माल आप बेचते हैं। पैसे सीधे आपको मिलते हैं।", "rules": [{"icon": "goods", "text": "जो माल पास में है, सिर्फ़ वही दिखाना"}, {"icon": "scale", "text": "ग्राहक के सामने तौलना"}, {"icon": "price", "text": "बुकिंग का भाव न बदलना"}, {"icon": "clock", "text": "माल कम पड़े तो तुरंत बताना"}, {"icon": "spray", "text": "छिड़काव के बाद के दिन पूरे करना", "sub": "दवा के लेबल पर लिखे हुए"}], "clauses": [{"title": "हमारा काम", "text": "किसान और ग्राहक एक-दूसरे को ढूँढ सकें, माल बुक कर सकें और उसका रिकॉर्ड रहे, इसके लिए हम ऐप देते हैं। हम माल न ख़रीदते हैं, न बेचते हैं, न रखते हैं, न जाँचते हैं और न पहुँचाते हैं। माल के पैसे हम न लेते हैं और न अपने पास रखते हैं।"}, {"title": "आपका सौदा", "text": "हर सौदा सिर्फ़ किसान और ग्राहक के बीच है। किसान बेचने वाला है और ग्राहक ख़रीदने वाला है।"}, {"title": "कौन इस्तेमाल कर सकता है", "text": "आपकी उम्र 18 साल या उससे ज़्यादा है। आपका नाम और मोबाइल नंबर सही और आपका अपना है। घर का कोई सदस्य आपके लिए ऐप चलाए, तो उसकी ज़िम्मेदारी आपकी है।"}, {"title": "किसान का वचन", "text": "किसान अपना वही माल दिखाए जो सच में उसके पास है। माल की सही जानकारी दे, ग्राहक के सामने तौले और बुकिंग का भाव रखे। छिड़काव के बाद लेबल पर लिखे दिन पूरे करे। माल के लिए क़ानून से लाइसेंस ज़रूरी हो, तो वह ले।"}, {"title": "ग्राहक का वचन", "text": "ग्राहक ज़रूरत जितना ही माल बुक करे, समय पर आए, माल देखकर ही ले और तय पैसे दे।"}, {"title": "पैसे", "text": "ग्राहक माल देखने के बाद सीधे किसान को पैसे देता है। कोई भी पहले से पैसे न माँगे। पैसे, OTP, पिन या बैंक की जानकारी माँगने के लिए हम कभी फ़ोन नहीं करते।"}, {"title": "मुलाक़ात", "text": "एक-दूसरे के साथ पहले 3 सौदे आमने-सामने मिलकर ही करने हैं। सुरक्षित जगह और समय आप चुनें और अपना ध्यान रखें।"}, {"title": "ऐप की जानकारी", "text": "ज़मीन और फ़सल का रिकॉर्ड, तारे और मंडी भाव आपको फ़ैसला लेने में मदद के लिए हैं। माल की गुणवत्ता, वज़न या भाव की यह हमारी गारंटी नहीं है।"}, {"title": "निजी जानकारी", "text": "बुकिंग के बाद किसान और ग्राहक को एक-दूसरे का नाम, मोबाइल नंबर और मिलने की जगह दिखती है। इसे सिर्फ़ उसी सौदे के लिए इस्तेमाल करना है। यह अनुमति हम अलग पेज पर माँगते हैं।"}, {"title": "परेशानी हो तो", "text": "पहले एक-दूसरे से बात करें। हल न निकले तो ऐप में शिकायत करें। हमारे शिकायत अधिकारी 48 घंटे में जवाब देते हैं और ऐप के रिकॉर्ड के आधार पर एक महीने में हल निकालने की कोशिश करते हैं। उपभोक्ता आयोग, पुलिस या अदालत जाने का आपका हक़ बना रहता है।"}, {"title": "खाता रोकना", "text": "झूठा माल, बार-बार बुकिंग न निभाना, धोखा, धमकी या नंबर का ग़लत इस्तेमाल होने पर हम माल छिपा सकते हैं या खाता रोक सकते हैं। हम कारण बताते हैं और आप दोबारा जाँच माँग सकते हैं।"}, {"title": "शुल्क", "text": "आज हम दोनों में से किसी से कमीशन नहीं लेते। किसान की सदस्यता उसके प्लान के हिसाब से चलती है। आगे शुल्क शुरू हुआ तो पहले बताएँगे और आपकी सहमति फिर लेंगे।"}, {"title": "हमारी ज़िम्मेदारी", "text": "ऐप ध्यान से चलाना, आपकी जानकारी सुरक्षित रखना और शिकायत पर कार्रवाई करना हमारी ज़िम्मेदारी है। माल, वज़न, भाव, पैसे, मुलाक़ात और व्यवहार की ज़िम्मेदारी किसान और ग्राहक की है। सामने वाले व्यक्ति से हुए नुक़सान के लिए, क़ानून जितनी इजाज़त देता है उस हद तक, हम ज़िम्मेदार नहीं हैं।"}, {"title": "आपके क़ानूनी हक़", "text": "उपभोक्ता क़ानून या किसी और क़ानून से मिला आपका कोई भी हक़ इस करार से कम नहीं होता।"}, {"title": "बदलाव", "text": "नियम बदले तो हम नए नियम दिखाएँगे और आपकी सहमति फिर लेंगे। पुराने सौदों पर वही नियम रहेंगे जो आपने तब माने थे।"}, {"title": "क़ानून", "text": "इस करार पर भारतीय क़ानून लागू है। क़ानून जिस अदालत या उपभोक्ता आयोग की इजाज़त देता है, वहाँ मामला ले जाया जा सकता है।"}]}'::jsonb),
  ('FARMER', 1, 'en', '{"lead": "We only connect you", "sub": "You sell the goods. The money comes straight to you.", "rules": [{"icon": "goods", "text": "I show only goods that I have"}, {"icon": "scale", "text": "I weigh in front of the customer"}, {"icon": "price", "text": "I do not change the booked price"}, {"icon": "clock", "text": "I tell at once if goods fall short"}, {"icon": "spray", "text": "I keep the waiting days after spraying", "sub": "As written on the label"}], "clauses": [{"title": "Our work", "text": "We give farmers and customers a place to find each other, book goods and keep a record. We do not buy, sell, store, test or transport the goods. We do not collect or hold the price of the goods."}, {"title": "Your deal", "text": "Each sale is a deal between the farmer and the customer only. The farmer is the seller and the customer is the buyer."}, {"title": "Who can join", "text": "You are 18 years or older. Your name and mobile number are true and your own. If a family member uses your account for you, you are responsible for what they do."}, {"title": "The farmer''s promise", "text": "I will list only my own goods that I really have. I will describe them truthfully, weigh them in front of the customer and keep the booked price. I will follow the waiting days on the label after spraying. I will hold any licence that the law asks for my goods."}, {"title": "The customer''s promise", "text": "I will book only what I need, come on time, check the goods before taking them and pay the fixed amount."}, {"title": "Payment", "text": "The customer pays the farmer directly, after seeing the goods. Neither side asks for money in advance. We never call to ask for money, an OTP, a PIN or bank details."}, {"title": "Meeting", "text": "Your first 3 deals with each other are done face to face. You choose a safe place and time, and take care of your own safety."}, {"title": "Information in the app", "text": "Land and crop records, stars and mandi rates are given to help you decide. They are not our promise about the quality, weight or price of the goods."}, {"title": "Private information", "text": "After a booking, the farmer and the customer see each other''s name, mobile number and meeting place. Use these only for that deal. We ask for this permission on a separate page."}, {"title": "If there is a problem", "text": "First talk to each other. If it is not solved, report it in the app. Our grievance officer replies within 48 hours and tries to solve it within one month, using the record in the app. You can still go to the consumer commission, the police or a court."}, {"title": "Stopping an account", "text": "We can hide goods or stop an account for false goods, repeated missed bookings, cheating, threats or misuse of a number. We tell you the reason, and you can ask us to check again."}, {"title": "Charges", "text": "Today we take no commission from either side. The farmer''s subscription follows its own plan. If we start a charge, we tell you before and ask for your agreement again."}, {"title": "What we are responsible for", "text": "We run the app with care, protect your information and act on complaints. The farmer and the customer are responsible for the goods, weight, price, payment, meeting and behaviour. As far as the law allows, we are not responsible for a loss caused by the other person."}, {"title": "Your legal rights", "text": "Nothing here takes away a right that consumer law or any other law gives you."}, {"title": "Changes", "text": "If we change these rules, we show you the new ones and ask you to agree again. Old deals follow the rules you had agreed to."}, {"title": "Law", "text": "Indian law applies. A case can be taken to the court or consumer commission that the law allows."}]}'::jsonb),
  ('CUSTOMER', 1, 'mr', '{"lead": "आम्ही फक्त ओळख करून देतो", "sub": "माल शेतकरी विकतो. पैसे थेट त्यालाच द्यायचे.", "rules": [{"icon": "look", "text": "आधी माल पाहीन, मग पैसे देईन"}, {"icon": "goods", "text": "गरजेपुरताच माल बुक करेन"}, {"icon": "clock", "text": "ठरलेल्या वेळेत येईन", "sub": "शक्य नसेल तर आधी कळवेन"}, {"icon": "money", "text": "ठरलेले पूर्ण पैसे देईन"}, {"icon": "place", "text": "परवानगीशिवाय शेतात जाणार नाही"}], "clauses": [{"title": "आमचे काम", "text": "शेतकरी आणि ग्राहक यांची ओळख व्हावी, माल बुक करता यावा आणि त्याची नोंद राहावी यासाठी आम्ही ॲप देतो. आम्ही माल विकत घेत नाही, विकत नाही, साठवत नाही, तपासत नाही आणि पोहोचवत नाही. मालाचे पैसे आम्ही घेत नाही आणि आमच्याकडे ठेवत नाही."}, {"title": "तुमचा व्यवहार", "text": "प्रत्येक व्यवहार फक्त शेतकरी आणि ग्राहक यांच्यातील आहे. शेतकरी विक्रेता आहे आणि ग्राहक खरेदीदार आहे."}, {"title": "कोण वापरू शकते", "text": "तुमचे वय 18 वर्षे किंवा त्याहून जास्त आहे. तुमचे नाव आणि मोबाईल नंबर खरा आणि स्वतःचा आहे. घरातील कोणी तुमच्यासाठी ॲप वापरत असेल, तर त्याची जबाबदारी तुमची आहे."}, {"title": "शेतकऱ्याचे वचन", "text": "मी माझ्याकडे खरोखर असलेला स्वतःचाच माल दाखवेन. मालाची खरी माहिती देईन, ग्राहकासमोर वजन करेन आणि बुकिंगचा दर पाळेन. फवारणीनंतर लेबलवर दिलेले दिवस पाळेन. माझ्या मालासाठी कायद्याने परवाना लागत असेल तर तो घेईन."}, {"title": "ग्राहकाचे वचन", "text": "मी गरजेपुरताच माल बुक करेन, वेळेवर येईन, माल पाहूनच घेईन आणि ठरलेले पैसे देईन."}, {"title": "पैसे", "text": "ग्राहक माल पाहिल्यानंतर थेट शेतकऱ्याला पैसे देतो. कोणीही आगाऊ पैसे मागायचे नाहीत. पैसे, OTP, पिन किंवा बँकेची माहिती मागण्यासाठी आम्ही कधीही फोन करत नाही."}, {"title": "भेट", "text": "एकमेकांशी होणारे पहिले 3 व्यवहार समोरासमोर भेटूनच करायचे. सुरक्षित जागा आणि वेळ तुम्ही निवडायची आणि स्वतःची काळजी घ्यायची."}, {"title": "ॲपमधील माहिती", "text": "जमीन व पिकाची नोंद, तारे आणि बाजारभाव ही माहिती तुम्हाला ठरवायला मदत व्हावी म्हणून आहे. मालाचा दर्जा, वजन किंवा दर याची ती आमची हमी नाही."}, {"title": "खाजगी माहिती", "text": "बुकिंग झाल्यावर शेतकरी आणि ग्राहक यांना एकमेकांचे नाव, मोबाईल नंबर आणि भेटण्याचे ठिकाण दिसते. ही माहिती फक्त त्या व्यवहारासाठी वापरायची. ही परवानगी आम्ही वेगळ्या पानावर मागतो."}, {"title": "अडचण आली तर", "text": "आधी एकमेकांशी बोला. प्रश्न सुटला नाही तर ॲपमध्ये तक्रार करा. आमचे तक्रार निवारण अधिकारी 48 तासांत उत्तर देतात आणि ॲपमधील नोंदीच्या आधारे एका महिन्यात प्रश्न सोडवण्याचा प्रयत्न करतात. ग्राहक आयोग, पोलीस किंवा न्यायालयात जाण्याचा तुमचा हक्क कायम राहतो."}, {"title": "खाते थांबवणे", "text": "खोटा माल, वारंवार बुकिंग न पाळणे, फसवणूक, धमकी किंवा नंबरचा गैरवापर झाल्यास आम्ही माल लपवू शकतो किंवा खाते थांबवू शकतो. आम्ही कारण सांगतो आणि तुम्ही पुन्हा तपासणी मागू शकता."}, {"title": "शुल्क", "text": "आज आम्ही दोघांकडूनही कमिशन घेत नाही. शेतकऱ्याचे सदस्यत्व त्याच्या योजनेप्रमाणे चालते. पुढे शुल्क सुरू केले तर आधी कळवू आणि तुमची पुन्हा संमती घेऊ."}, {"title": "आमची जबाबदारी", "text": "ॲप काळजीपूर्वक चालवणे, तुमची माहिती सुरक्षित ठेवणे आणि तक्रारीवर कारवाई करणे ही आमची जबाबदारी आहे. माल, वजन, दर, पैसे, भेट आणि वागणूक याची जबाबदारी शेतकरी आणि ग्राहक यांची आहे. समोरच्या व्यक्तीमुळे झालेल्या नुकसानीस, कायद्याने परवानगी असेल तेवढ्या मर्यादेत, आम्ही जबाबदार नाही."}, {"title": "तुमचे कायदेशीर हक्क", "text": "ग्राहक संरक्षण कायदा किंवा इतर कायद्याने दिलेला तुमचा कोणताही हक्क या कराराने कमी होत नाही."}, {"title": "बदल", "text": "नियम बदलले तर आम्ही नवे नियम दाखवू आणि पुन्हा संमती घेऊ. जुन्या व्यवहारांना तुम्ही तेव्हा मान्य केलेले नियम लागू राहतील."}, {"title": "कायदा", "text": "या कराराला भारतीय कायदा लागू आहे. कायद्याने परवानगी दिलेल्या न्यायालयात किंवा ग्राहक आयोगात दावा करता येतो."}]}'::jsonb),
  ('CUSTOMER', 1, 'hi', '{"lead": "हम सिर्फ़ पहचान कराते हैं", "sub": "माल किसान बेचता है। पैसे सीधे उसी को देने हैं।", "rules": [{"icon": "look", "text": "पहले माल देखना, फिर पैसे देना"}, {"icon": "goods", "text": "ज़रूरत जितना ही माल बुक करना"}, {"icon": "clock", "text": "तय समय पर आना", "sub": "न आ सकें तो पहले बताना"}, {"icon": "money", "text": "तय पूरे पैसे देना"}, {"icon": "place", "text": "बिना इजाज़त खेत में न जाना"}], "clauses": [{"title": "हमारा काम", "text": "किसान और ग्राहक एक-दूसरे को ढूँढ सकें, माल बुक कर सकें और उसका रिकॉर्ड रहे, इसके लिए हम ऐप देते हैं। हम माल न ख़रीदते हैं, न बेचते हैं, न रखते हैं, न जाँचते हैं और न पहुँचाते हैं। माल के पैसे हम न लेते हैं और न अपने पास रखते हैं।"}, {"title": "आपका सौदा", "text": "हर सौदा सिर्फ़ किसान और ग्राहक के बीच है। किसान बेचने वाला है और ग्राहक ख़रीदने वाला है।"}, {"title": "कौन इस्तेमाल कर सकता है", "text": "आपकी उम्र 18 साल या उससे ज़्यादा है। आपका नाम और मोबाइल नंबर सही और आपका अपना है। घर का कोई सदस्य आपके लिए ऐप चलाए, तो उसकी ज़िम्मेदारी आपकी है।"}, {"title": "किसान का वचन", "text": "किसान अपना वही माल दिखाए जो सच में उसके पास है। माल की सही जानकारी दे, ग्राहक के सामने तौले और बुकिंग का भाव रखे। छिड़काव के बाद लेबल पर लिखे दिन पूरे करे। माल के लिए क़ानून से लाइसेंस ज़रूरी हो, तो वह ले।"}, {"title": "ग्राहक का वचन", "text": "ग्राहक ज़रूरत जितना ही माल बुक करे, समय पर आए, माल देखकर ही ले और तय पैसे दे।"}, {"title": "पैसे", "text": "ग्राहक माल देखने के बाद सीधे किसान को पैसे देता है। कोई भी पहले से पैसे न माँगे। पैसे, OTP, पिन या बैंक की जानकारी माँगने के लिए हम कभी फ़ोन नहीं करते।"}, {"title": "मुलाक़ात", "text": "एक-दूसरे के साथ पहले 3 सौदे आमने-सामने मिलकर ही करने हैं। सुरक्षित जगह और समय आप चुनें और अपना ध्यान रखें।"}, {"title": "ऐप की जानकारी", "text": "ज़मीन और फ़सल का रिकॉर्ड, तारे और मंडी भाव आपको फ़ैसला लेने में मदद के लिए हैं। माल की गुणवत्ता, वज़न या भाव की यह हमारी गारंटी नहीं है।"}, {"title": "निजी जानकारी", "text": "बुकिंग के बाद किसान और ग्राहक को एक-दूसरे का नाम, मोबाइल नंबर और मिलने की जगह दिखती है। इसे सिर्फ़ उसी सौदे के लिए इस्तेमाल करना है। यह अनुमति हम अलग पेज पर माँगते हैं।"}, {"title": "परेशानी हो तो", "text": "पहले एक-दूसरे से बात करें। हल न निकले तो ऐप में शिकायत करें। हमारे शिकायत अधिकारी 48 घंटे में जवाब देते हैं और ऐप के रिकॉर्ड के आधार पर एक महीने में हल निकालने की कोशिश करते हैं। उपभोक्ता आयोग, पुलिस या अदालत जाने का आपका हक़ बना रहता है।"}, {"title": "खाता रोकना", "text": "झूठा माल, बार-बार बुकिंग न निभाना, धोखा, धमकी या नंबर का ग़लत इस्तेमाल होने पर हम माल छिपा सकते हैं या खाता रोक सकते हैं। हम कारण बताते हैं और आप दोबारा जाँच माँग सकते हैं।"}, {"title": "शुल्क", "text": "आज हम दोनों में से किसी से कमीशन नहीं लेते। किसान की सदस्यता उसके प्लान के हिसाब से चलती है। आगे शुल्क शुरू हुआ तो पहले बताएँगे और आपकी सहमति फिर लेंगे।"}, {"title": "हमारी ज़िम्मेदारी", "text": "ऐप ध्यान से चलाना, आपकी जानकारी सुरक्षित रखना और शिकायत पर कार्रवाई करना हमारी ज़िम्मेदारी है। माल, वज़न, भाव, पैसे, मुलाक़ात और व्यवहार की ज़िम्मेदारी किसान और ग्राहक की है। सामने वाले व्यक्ति से हुए नुक़सान के लिए, क़ानून जितनी इजाज़त देता है उस हद तक, हम ज़िम्मेदार नहीं हैं।"}, {"title": "आपके क़ानूनी हक़", "text": "उपभोक्ता क़ानून या किसी और क़ानून से मिला आपका कोई भी हक़ इस करार से कम नहीं होता।"}, {"title": "बदलाव", "text": "नियम बदले तो हम नए नियम दिखाएँगे और आपकी सहमति फिर लेंगे। पुराने सौदों पर वही नियम रहेंगे जो आपने तब माने थे।"}, {"title": "क़ानून", "text": "इस करार पर भारतीय क़ानून लागू है। क़ानून जिस अदालत या उपभोक्ता आयोग की इजाज़त देता है, वहाँ मामला ले जाया जा सकता है।"}]}'::jsonb),
  ('CUSTOMER', 1, 'en', '{"lead": "We only connect you", "sub": "The farmer sells the goods. Pay the money straight to him.", "rules": [{"icon": "look", "text": "I see the goods first, then pay"}, {"icon": "goods", "text": "I book only what I need"}, {"icon": "clock", "text": "I come at the fixed time", "sub": "Or I tell before"}, {"icon": "money", "text": "I pay the full fixed amount"}, {"icon": "place", "text": "I do not enter a farm without permission"}], "clauses": [{"title": "Our work", "text": "We give farmers and customers a place to find each other, book goods and keep a record. We do not buy, sell, store, test or transport the goods. We do not collect or hold the price of the goods."}, {"title": "Your deal", "text": "Each sale is a deal between the farmer and the customer only. The farmer is the seller and the customer is the buyer."}, {"title": "Who can join", "text": "You are 18 years or older. Your name and mobile number are true and your own. If a family member uses your account for you, you are responsible for what they do."}, {"title": "The farmer''s promise", "text": "I will list only my own goods that I really have. I will describe them truthfully, weigh them in front of the customer and keep the booked price. I will follow the waiting days on the label after spraying. I will hold any licence that the law asks for my goods."}, {"title": "The customer''s promise", "text": "I will book only what I need, come on time, check the goods before taking them and pay the fixed amount."}, {"title": "Payment", "text": "The customer pays the farmer directly, after seeing the goods. Neither side asks for money in advance. We never call to ask for money, an OTP, a PIN or bank details."}, {"title": "Meeting", "text": "Your first 3 deals with each other are done face to face. You choose a safe place and time, and take care of your own safety."}, {"title": "Information in the app", "text": "Land and crop records, stars and mandi rates are given to help you decide. They are not our promise about the quality, weight or price of the goods."}, {"title": "Private information", "text": "After a booking, the farmer and the customer see each other''s name, mobile number and meeting place. Use these only for that deal. We ask for this permission on a separate page."}, {"title": "If there is a problem", "text": "First talk to each other. If it is not solved, report it in the app. Our grievance officer replies within 48 hours and tries to solve it within one month, using the record in the app. You can still go to the consumer commission, the police or a court."}, {"title": "Stopping an account", "text": "We can hide goods or stop an account for false goods, repeated missed bookings, cheating, threats or misuse of a number. We tell you the reason, and you can ask us to check again."}, {"title": "Charges", "text": "Today we take no commission from either side. The farmer''s subscription follows its own plan. If we start a charge, we tell you before and ask for your agreement again."}, {"title": "What we are responsible for", "text": "We run the app with care, protect your information and act on complaints. The farmer and the customer are responsible for the goods, weight, price, payment, meeting and behaviour. As far as the law allows, we are not responsible for a loss caused by the other person."}, {"title": "Your legal rights", "text": "Nothing here takes away a right that consumer law or any other law gives you."}, {"title": "Changes", "text": "If we change these rules, we show you the new ones and ask you to agree again. Old deals follow the rules you had agreed to."}, {"title": "Law", "text": "Indian law applies. A case can be taken to the court or consumer commission that the law allows."}]}'::jsonb),
  ('CONTACT', 1, 'mr', '{"lead": "बुकिंग झाल्यावर दोघांना एकमेकांशी बोलता यावे म्हणून ही माहिती दिसेल.", "sub": "", "rules": [{"icon": "name", "text": "तुमचे नाव"}, {"icon": "phone", "text": "तुमचा मोबाईल नंबर"}, {"icon": "place", "text": "भेटण्याचे ठिकाण", "sub": "शेतकऱ्याने निवडलेले"}], "clauses": [{"title": "कधी दिसते", "text": "बुकिंगआधी फक्त गाव दिसते. बुकिंग झाल्यावर वरील माहिती दिसते."}, {"title": "कशासाठी वापरतो", "text": "ही माहिती फक्त या व्यवहारासाठी आहे. आम्ही ती जाहिरातीसाठी देत नाही."}, {"title": "परवानगी बंद करणे", "text": "ही परवानगी तुम्ही याच पानावरून कधीही बंद करू शकता. त्यानंतर नवीन बुकिंग होणार नाही."}]}'::jsonb),
  ('CONTACT', 1, 'hi', '{"lead": "बुकिंग के बाद दोनों एक-दूसरे से बात कर सकें, इसलिए यह जानकारी दिखेगी।", "sub": "", "rules": [{"icon": "name", "text": "आपका नाम"}, {"icon": "phone", "text": "आपका मोबाइल नंबर"}, {"icon": "place", "text": "मिलने की जगह", "sub": "किसान की चुनी हुई"}], "clauses": [{"title": "कब दिखती है", "text": "बुकिंग से पहले सिर्फ़ गाँव दिखता है। बुकिंग के बाद ऊपर की जानकारी दिखती है।"}, {"title": "किस काम के लिए", "text": "यह जानकारी सिर्फ़ इस सौदे के लिए है। हम इसे विज्ञापन के लिए नहीं देते।"}, {"title": "अनुमति बंद करना", "text": "यह अनुमति आप इसी पेज से कभी भी बंद कर सकते हैं। उसके बाद नई बुकिंग नहीं होगी।"}]}'::jsonb),
  ('CONTACT', 1, 'en', '{"lead": "After a booking, you both see this so that you can talk to each other.", "sub": "", "rules": [{"icon": "name", "text": "Your name"}, {"icon": "phone", "text": "Your mobile number"}, {"icon": "place", "text": "The meeting place", "sub": "Chosen by the farmer"}], "clauses": [{"title": "When it shows", "text": "Before a booking only the village shows. After a booking the details above show."}, {"title": "What it is used for", "text": "This information is only for this deal. We do not give it for advertising."}, {"title": "Taking the permission back", "text": "You can take this permission back on this page at any time. After that there are no new bookings."}]}'::jsonb)
ON CONFLICT (kind, version, language) DO NOTHING;

-- ================================================================ inside helpers
/* The clock where the farmers are. */
CREATE OR REPLACE FUNCTION public.produce_clock()
 RETURNS timestamp LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT now() AT TIME ZONE (public.farm_services_policy() ->> 'timezone')
$function$;

/* Whether this person agreed to the version in use, to the rules and to showing name and number. */
CREATE OR REPLACE FUNCTION public.produce_terms_state(p_account_id uuid, p_role text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('terms', NOT x.needed OR coalesce(t.ok, false), 'contact', NOT x.needed OR coalesce(c.ok, false), 'terms_at', t.created_at, 'contact_at', c.created_at)
    FROM (SELECT coalesce((p ->> 'terms_needed')::boolean, true) AS needed, (p ->> 'terms_version')::integer AS version FROM (SELECT public.produce_policy() AS p) y) x
    LEFT JOIN LATERAL (SELECT a.agreed AND a.version = x.version AS ok, a.created_at FROM public.account_agreements a WHERE a.account_id = p_account_id AND a.role = p_role AND a.kind = 'TERMS' ORDER BY a.created_at DESC LIMIT 1) t ON true
    LEFT JOIN LATERAL (SELECT a.agreed AND a.version = x.version AS ok, a.created_at FROM public.account_agreements a WHERE a.account_id = p_account_id AND a.role = p_role AND a.kind = 'CONTACT' ORDER BY a.created_at DESC LIMIT 1) c ON true
$function$;

CREATE OR REPLACE FUNCTION public.produce_need_terms(p_account_id uuid, p_role text)
 RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v jsonb := public.produce_terms_state(p_account_id, p_role);
BEGIN
  IF NOT ((v ->> 'terms')::boolean AND (v ->> 'contact')::boolean) THEN RAISE EXCEPTION 'SALE_TERMS_NEEDED'; END IF;
END
$function$;

/* One of the two does not want to deal with the other. */
CREATE OR REPLACE FUNCTION public.produce_blocked(p_a uuid, p_b uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.account_blocks b WHERE b.lifted_at IS NULL AND ((b.account_id = p_a AND b.blocked_id = p_b) OR (b.account_id = p_b AND b.blocked_id = p_a)))
$function$;

/* The next token of a farmer for one day. Called with the goods already locked. */
CREATE OR REPLACE FUNCTION public.produce_next_token(p_farmer_id uuid, p_day date)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('produce_token:' || p_farmer_id::text || p_day::text, 0));
  RETURN (SELECT coalesce(max(o.token_no), 0) + 1 FROM public.produce_orders o WHERE o.farmer_id = p_farmer_id AND o.needed_on = p_day);
END
$function$;

/* The last day on which a customer rests because he did not come on several days; NULL when he may book. */
CREATE OR REPLACE FUNCTION public.produce_customer_rest(p_customer_id uuid)
 RETURNS date LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN (p ->> 'miss_limit')::integer > 0 AND m.days >= (p ->> 'miss_limit')::integer AND m.last + (p ->> 'miss_rest_days')::integer >= public.farm_services_today()
              THEN m.last + (p ->> 'miss_rest_days')::integer END
    FROM (SELECT public.produce_policy() AS p) x
    CROSS JOIN LATERAL (SELECT count(DISTINCT o.needed_on) AS days, max(o.needed_on) AS last FROM public.produce_orders o
                         WHERE o.customer_id = p_customer_id AND o.close_reason = 'NOT_CAME' AND o.needed_on > public.farm_services_today() - (p ->> 'miss_window_days')::integer) m
$function$;

/* The farmer's sale as he sees it himself. */
CREATE OR REPLACE FUNCTION public.produce_stall_card(p_farmer_id uuid)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('is_open', s.is_open, 'land_id', s.land_id, 'village_id', s.village_id, 'place', s.place_name, 'spot', s.spot, 'has_pin', s.has_pin,
           'lat', CASE WHEN s.has_pin THEN s.lat END, 'lon', CASE WHEN s.has_pin THEN s.lon END,
           'weekdays', to_jsonb(s.weekdays), 'from', to_char(s.start_time, 'HH24:MI'), 'to', to_char(s.end_time, 'HH24:MI'),
           'rest_until', CASE WHEN s.rest_until >= public.farm_services_today() THEN s.rest_until END)
    FROM public.produce_stalls s WHERE s.farmer_id = p_farmer_id
$function$;

/* The farmer may say "did not come": he was to come and take it, his day and hours are over, and nothing was said on either side. */
CREATE OR REPLACE FUNCTION public.produce_may_miss(o public.produce_orders)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT o.status = 'ACCEPTED' AND o.way = 'PICKUP' AND o.farmer_given_at IS NULL AND o.customer_got_at IS NULL AND o.farmer_paid_at IS NULL AND o.customer_paid_at IS NULL
     AND public.produce_clock() >= o.needed_on + coalesce((SELECT s.end_time FROM public.produce_stalls s WHERE s.farmer_id = o.farmer_id), '23:59'::time)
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
           'place', CASE WHEN p_side = 'FARMER' THEN o.customer_place ELSE coalesce(s.place_name, i.place_name) END,
           'farmer_given_at', o.farmer_given_at, 'customer_got_at', o.customer_got_at, 'customer_not_got_at', o.customer_not_got_at,
           'farmer_paid_at', o.farmer_paid_at, 'customer_paid_at', o.customer_paid_at, 'payment_method', o.payment_method,
           'done_at', o.done_at, 'closed_by', o.closed_by, 'close_reason', o.close_reason, 'token', o.token_no,
           'sale', CASE WHEN s.farmer_id IS NOT NULL AND o.status = 'ACCEPTED' THEN jsonb_build_object('from', to_char(s.start_time, 'HH24:MI'), 'to', to_char(s.end_time, 'HH24:MI'), 'spot', s.spot,
             'changed', p_side = 'CUSTOMER' AND o.token_no IS NOT NULL AND s.changed_at > o.created_at) END,
           -- the first deals of two people: both are reminded to meet and not to pay before
           'deal', CASE WHEN o.status = 'ACCEPTED' AND d.n < (public.produce_policy() ->> 'first_deals')::integer THEN d.n + 1 END, 'first_deals', (public.produce_policy() ->> 'first_deals')::integer,
           'may_miss', p_side = 'FARMER' AND public.produce_may_miss(o), 'can_report', o.accepted_at IS NOT NULL,
           'reports', coalesce((SELECT jsonb_agg(jsonb_build_object('reason', r.reason, 'status', r.status, 'answer', r.answer, 'created_at', r.created_at) ORDER BY r.created_at) FROM public.produce_reports r WHERE r.order_id = o.id AND r.reporter_id = CASE WHEN p_side = 'FARMER' THEN o.farmer_id ELSE o.customer_id END), '[]'::jsonb),
           'blocked', EXISTS (SELECT 1 FROM public.account_blocks b WHERE b.lifted_at IS NULL AND b.account_id = CASE WHEN p_side = 'FARMER' THEN o.farmer_id ELSE o.customer_id END AND b.blocked_id = CASE WHEN p_side = 'FARMER' THEN o.customer_id ELSE o.farmer_id END))
      || CASE WHEN x.open THEN jsonb_build_object('name', a.display_name, 'mobile', a.mobile_number) ELSE '{}'::jsonb END
      || CASE WHEN x.open AND p_side = 'CUSTOMER' AND o.way = 'PICKUP' AND o.status = 'ACCEPTED'
              THEN jsonb_build_object('lat', coalesce(s.lat, l.center_lat, i.lat), 'lon', coalesce(s.lon, l.center_lon, i.lon)) ELSE '{}'::jsonb END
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
    LEFT JOIN public.produce_stalls s ON s.farmer_id = o.farmer_id
    CROSS JOIN LATERAL (SELECT count(*)::integer AS n FROM public.produce_orders z WHERE z.farmer_id = o.farmer_id AND z.customer_id = o.customer_id AND z.status = 'DONE') d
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
    'shown', EXISTS (SELECT 1 FROM public.produce_stalls s WHERE s.farmer_id = i.farmer_id AND s.is_open AND (s.rest_until IS NULL OR s.rest_until < public.farm_services_today())) AND i.status = 'LIVE' AND i.stock_base > 0 AND i.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(i.crop_id, i.goods_code)),
    'score', public.produce_score(i.farmer_id, i.id))
    FROM public.produce_units u WHERE u.code = i.unit_code
$function$;

/* Ends orders where one side said both things (goods and money) and the other has not answered for some days, and gives back goods of bookings nobody said anything about. */
CREATE OR REPLACE FUNCTION public.produce_close_silent(p_farmer_id uuid, p_customer_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_pol   jsonb := public.produce_policy();
  v_day   date  := public.farm_services_today() - (v_pol ->> 'no_word_days')::integer;
  r       record;
BEGIN
  UPDATE public.produce_orders o SET status = 'DONE', done_at = now(), updated_at = now()
    FROM (SELECT now() - make_interval(days => (v_pol ->> 'done_no_answer_days')::integer) AS before) x
   WHERE (o.farmer_id = p_farmer_id OR o.customer_id = p_customer_id) AND o.status = 'ACCEPTED'
     AND ((o.farmer_given_at IS NOT NULL AND o.farmer_paid_at IS NOT NULL AND greatest(o.farmer_given_at, o.farmer_paid_at) < x.before)
       OR (o.customer_got_at IS NOT NULL AND o.customer_paid_at IS NOT NULL AND greatest(o.customer_got_at, o.customer_paid_at) < x.before));
  FOR r IN SELECT o.id, o.item_id FROM public.produce_orders o
            WHERE (o.farmer_id = p_farmer_id OR o.customer_id = p_customer_id) AND o.status = 'ACCEPTED' AND o.needed_on < v_day
              AND o.farmer_given_at IS NULL AND o.customer_got_at IS NULL AND o.farmer_paid_at IS NULL AND o.customer_paid_at IS NULL ORDER BY o.item_id
  LOOP
    -- the goods are locked before the order, as everywhere
    PERFORM 1 FROM public.produce_items i WHERE i.id = r.item_id FOR UPDATE;
    WITH c AS (UPDATE public.produce_orders o SET status = 'CANCELLED', close_reason = 'NO_WORD', closed_at = now(), updated_at = now()
                WHERE o.id = r.id AND o.status = 'ACCEPTED' AND o.farmer_given_at IS NULL AND o.customer_got_at IS NULL AND o.farmer_paid_at IS NULL AND o.customer_paid_at IS NULL RETURNING o.base_quantity)
    UPDATE public.produce_items i SET stock_base = i.stock_base + c.base_quantity, updated_at = now() FROM c WHERE i.id = r.item_id;
  END LOOP;
END
$function$;

-- ================================================================ rules and permission
/* The rules, the agreement and the contact permission in the person's language, and what he agreed to already. */
CREATE OR REPLACE FUNCTION public.produce_terms(p_role text, p_language text DEFAULT 'en')
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me  uuid;
  v_pol jsonb := public.produce_policy();
  v_ver integer := (v_pol ->> 'terms_version')::integer;
BEGIN
  IF p_role = 'FARMER' THEN v_me := public.produce_farmer(); ELSIF p_role = 'CUSTOMER' THEN v_me := public.produce_customer(); ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  RETURN public.produce_terms_state(v_me, p_role) || jsonb_build_object('version', v_ver, 'help_phone', v_pol ->> 'help_phone', 'help_email', v_pol ->> 'help_email', 'fraud_phone', v_pol ->> 'fraud_phone',
    'rules', (SELECT jsonb_build_object('language', m.language, 'body', m.body) FROM public.market_terms m WHERE m.kind = p_role AND m.version = v_ver AND m.language IN (p_language, 'en') ORDER BY m.language = p_language DESC LIMIT 1),
    'permission', (SELECT jsonb_build_object('language', m.language, 'body', m.body) FROM public.market_terms m WHERE m.kind = 'CONTACT' AND m.version = v_ver AND m.language IN (p_language, 'en') ORDER BY m.language = p_language DESC LIMIT 1));
END
$function$;

/* Writes one agreement. The contact permission can also be taken back; then the farmer's sale closes and new bookings stop. */
CREATE OR REPLACE FUNCTION public.produce_agree(p_role text, p_kind text, p_agreed boolean, p_version integer, p_language text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me   uuid;
  v_body jsonb;
  v_now  jsonb;
BEGIN
  IF p_role = 'FARMER' THEN v_me := public.produce_farmer(); ELSIF p_role = 'CUSTOMER' THEN v_me := public.produce_customer(); ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  IF p_agreed IS NULL OR coalesce(p_kind, '') NOT IN ('TERMS', 'CONTACT') OR (p_kind = 'TERMS' AND NOT p_agreed) THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  -- he agreed to what was on his screen: an old version is not taken for the new one
  IF p_version IS DISTINCT FROM (public.produce_policy() ->> 'terms_version')::integer THEN RAISE EXCEPTION 'SALE_TERMS_CHANGED'; END IF;
  SELECT m.body INTO v_body FROM public.market_terms m WHERE m.kind = CASE WHEN p_kind = 'CONTACT' THEN 'CONTACT' ELSE p_role END AND m.version = p_version AND m.language = p_language;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('produce_agree:' || v_me::text, 0));
  SELECT to_jsonb(a) INTO v_now FROM public.account_agreements a WHERE a.account_id = v_me AND a.role = p_role AND a.kind = p_kind ORDER BY a.created_at DESC LIMIT 1;
  -- a tap sent twice writes one line
  IF v_now IS NULL OR (v_now ->> 'agreed')::boolean IS DISTINCT FROM p_agreed OR (v_now ->> 'version')::integer <> p_version THEN
    INSERT INTO public.account_agreements (account_id, role, kind, agreed, version, language, text_sha256, device, created_at)
    VALUES (v_me, p_role, p_kind, p_agreed, p_version, p_language, encode(sha256(convert_to(v_body::text, 'UTF8')), 'hex'), left(nullif(current_setting('request.headers', true), '')::jsonb ->> 'user-agent', 300), clock_timestamp());
  END IF;
  IF p_role = 'FARMER' AND NOT p_agreed THEN UPDATE public.produce_stalls SET is_open = false, updated_at = now() WHERE farmer_id = v_me; END IF;
  RETURN public.produce_terms(p_role, p_language);
END
$function$;

-- ================================================================ the farmer sells
/* His goods and his customers' orders. */
CREATE OR REPLACE FUNCTION public.produce_my_sale()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_farmer uuid := public.produce_farmer();
BEGIN
  PERFORM public.produce_close_silent(v_farmer, NULL);
  RETURN jsonb_build_object(
    'currency', public.produce_policy() ->> 'currency',
    'score',  public.produce_score(v_farmer),
    'stall',  public.produce_stall_card(v_farmer),
    'agreed', public.produce_terms_state(v_farmer, 'FARMER'),
    'items',  coalesce((SELECT jsonb_agg(public.produce_item_card(i) ORDER BY i.created_at DESC) FROM public.produce_items i WHERE i.farmer_id = v_farmer AND i.status <> 'ENDED'), '[]'::jsonb),
    'orders', coalesce((SELECT jsonb_agg(public.produce_order_card(o, 'FARMER') ORDER BY o.created_at DESC)
                          FROM (SELECT * FROM public.produce_orders x WHERE x.farmer_id = v_farmer ORDER BY x.created_at DESC LIMIT 100) o), '[]'::jsonb));
END
$function$;

/* Sets where and when he sells, and opens the sale: {land_id | village_id, spot, lat, lon, weekdays, from, to}. */
CREATE OR REPLACE FUNCTION public.produce_stall_save(p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
  s        public.produce_stalls%ROWTYPE;
  l        record;
  v        record;
  v_lat    numeric;
  v_lon    numeric;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  PERFORM public.produce_need_terms(v_farmer, 'FARMER');
  BEGIN
    s.land_id := nullif(p ->> 'land_id', '')::uuid; s.village_id := nullif(p ->> 'village_id', '')::uuid;
    v_lat := (p ->> 'lat')::numeric; v_lon := (p ->> 'lon')::numeric;
    s.start_time := (p ->> 'from')::time; s.end_time := (p ->> 'to')::time;
    s.weekdays := ARRAY(SELECT DISTINCT x::smallint FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p -> 'weekdays') = 'array' THEN p -> 'weekdays' ELSE '[]'::jsonb END) x ORDER BY 1);
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow OR numeric_value_out_of_range THEN RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END;
  s.spot := nullif(left(btrim(regexp_replace(coalesce(p ->> 'spot', ''), '\s+', ' ', 'g')), 80), '');
  IF s.start_time IS NULL OR s.end_time IS NULL OR s.end_time <= s.start_time OR cardinality(s.weekdays) = 0 OR NOT s.weekdays <@ '{0,1,2,3,4,5,6}'::smallint[] THEN RAISE EXCEPTION 'SALE_TIME_INVALID'; END IF;

  -- where: one of his lands, else a village he chose
  IF s.land_id IS NOT NULL THEN
    SELECT x.center_lat, x.center_lon, x.village_id, public.produce_land_place(x.id) AS place INTO l FROM public.lands x WHERE x.id = s.land_id AND x.farmer_id = v_farmer AND x.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'SALE_PLACE_NEEDED'; END IF;
    s.village_id := l.village_id; s.place_name := l.place; s.lat := l.center_lat; s.lon := l.center_lon;
  ELSIF s.village_id IS NOT NULL THEN
    SELECT x.name, x.center_lat, x.center_lon INTO v FROM public.villages x WHERE x.id = s.village_id;
    IF FOUND THEN s.place_name := v.name; s.lat := v.center_lat; s.lon := v.center_lon; END IF;
  END IF;
  IF s.place_name IS NULL OR s.lat IS NULL OR s.lon IS NULL THEN RAISE EXCEPTION 'SALE_PLACE_NEEDED'; END IF;
  -- the point he set on the spot; it must be near the place he named
  s.has_pin := v_lat IS NOT NULL AND v_lon IS NOT NULL;
  IF s.has_pin THEN
    IF v_lat NOT BETWEEN -90 AND 90 OR v_lon NOT BETWEEN -180 AND 180 THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
    IF public.geo_distance_km(v_lat, v_lon, s.lat, s.lon) > (v_pol ->> 'pin_max_km')::numeric THEN RAISE EXCEPTION 'SALE_PIN_FAR'; END IF;
    s.lat := round(v_lat, 6); s.lon := round(v_lon, 6);
  END IF;

  INSERT INTO public.produce_stalls AS t (farmer_id, is_open, land_id, village_id, place_name, spot, lat, lon, has_pin, weekdays, start_time, end_time)
  VALUES (v_farmer, true, s.land_id, s.village_id, left(s.place_name, 120), s.spot, s.lat, s.lon, s.has_pin, s.weekdays, s.start_time, s.end_time)
  ON CONFLICT (farmer_id) DO UPDATE SET is_open = true, land_id = EXCLUDED.land_id, village_id = EXCLUDED.village_id, place_name = EXCLUDED.place_name, spot = EXCLUDED.spot, lat = EXCLUDED.lat, lon = EXCLUDED.lon,
    has_pin = EXCLUDED.has_pin, weekdays = EXCLUDED.weekdays, start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time, updated_at = now(),
    changed_at = CASE WHEN (t.place_name, t.spot, t.lat, t.lon, t.weekdays, t.start_time, t.end_time) IS DISTINCT FROM (EXCLUDED.place_name, EXCLUDED.spot, EXCLUDED.lat, EXCLUDED.lon, EXCLUDED.weekdays, EXCLUDED.start_time, EXCLUDED.end_time) THEN now() ELSE t.changed_at END;
  RETURN public.produce_my_sale();
END
$function$;

/* Opens or closes the sale with one tap. Bookings that are already made stay. */
CREATE OR REPLACE FUNCTION public.produce_stall_open(p_open boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_farmer uuid := public.produce_farmer();
BEGIN
  IF p_open IS NULL THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  IF p_open THEN PERFORM public.produce_need_terms(v_farmer, 'FARMER'); END IF;
  UPDATE public.produce_stalls SET is_open = p_open, updated_at = now() WHERE farmer_id = v_farmer;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_PLACE_NEEDED'; END IF;
  RETURN public.produce_my_sale();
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

  PERFORM public.produce_need_terms(v_farmer, 'FARMER');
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

/* The farmer's word on an order: YES, NO, GIVEN, PAID (money received), CANCEL, RATE. */
CREATE OR REPLACE FUNCTION public.produce_order_farmer(p_order_id uuid, p_step text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_farmer uuid  := public.produce_farmer();
  v_pol    jsonb := public.produce_policy();
  o        public.produce_orders%ROWTYPE;
  i        public.produce_items%ROWTYPE;
  v_rate   record;
  v_method text;
BEGIN
  -- the goods are locked before the order, in every function, so two people cannot block each other
  SELECT x.* INTO i FROM public.produce_items x WHERE x.id = (SELECT y.item_id FROM public.produce_orders y WHERE y.id = p_order_id AND y.farmer_id = v_farmer) FOR UPDATE;
  SELECT * INTO o FROM public.produce_orders WHERE id = p_order_id AND farmer_id = v_farmer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_ORDER_NOT_FOUND'; END IF;
  CASE p_step
    WHEN 'YES' THEN
      IF o.status <> 'ASKED' OR o.created_at < now() - make_interval(hours => (v_pol ->> 'answer_hours')::integer) THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      IF i.stock_base < o.base_quantity THEN RAISE EXCEPTION 'SALE_STOCK_SHORT'; END IF;
      UPDATE public.produce_items SET stock_base = stock_base - o.base_quantity, updated_at = now() WHERE id = i.id;
      UPDATE public.produce_orders SET status = 'ACCEPTED', accepted_at = now(), token_no = public.produce_next_token(o.farmer_id, o.needed_on), updated_at = now() WHERE id = o.id;
    WHEN 'NO' THEN
      IF o.status <> 'ASKED' THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_orders SET status = 'DECLINED', closed_by = 'FARMER', closed_at = now(), updated_at = now() WHERE id = o.id;
    WHEN 'CANCEL' THEN
      IF o.status <> 'ACCEPTED' OR o.farmer_given_at IS NOT NULL OR o.customer_got_at IS NOT NULL OR o.farmer_paid_at IS NOT NULL OR o.customer_paid_at IS NOT NULL THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_items SET stock_base = stock_base + o.base_quantity, updated_at = now() WHERE id = i.id;
      UPDATE public.produce_orders SET status = 'CANCELLED', closed_by = 'FARMER', close_reason = 'FARMER_CANNOT', closed_at = now(), updated_at = now() WHERE id = o.id;
      -- bookings he could not keep on several days: his goods rest for a while
      UPDATE public.produce_stalls s SET rest_until = public.farm_services_today() + (v_pol ->> 'miss_rest_days')::integer, updated_at = now()
       WHERE s.farmer_id = v_farmer AND (v_pol ->> 'miss_limit')::integer > 0 AND (s.rest_until IS NULL OR s.rest_until < public.farm_services_today())
         AND (SELECT count(DISTINCT x.needed_on) FROM public.produce_orders x WHERE x.farmer_id = v_farmer AND x.close_reason = 'FARMER_CANNOT'
                 AND (x.closed_at AT TIME ZONE 'UTC')::date > greatest(public.farm_services_today() - (v_pol ->> 'miss_window_days')::integer, coalesce(s.rest_until, '-infinity'::date))) >= (v_pol ->> 'miss_limit')::integer;
    WHEN 'NOT_CAME' THEN
      IF NOT public.produce_may_miss(o) THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_items SET stock_base = stock_base + o.base_quantity, updated_at = now() WHERE id = i.id;
      UPDATE public.produce_orders SET status = 'CANCELLED', closed_by = 'FARMER', close_reason = 'NOT_CAME', closed_at = now(), updated_at = now() WHERE id = o.id;
    WHEN 'GIVEN' THEN
      IF o.status <> 'ACCEPTED' THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      UPDATE public.produce_orders SET farmer_given_at = coalesce(farmer_given_at, now()), customer_not_got_at = NULL, updated_at = now() WHERE id = o.id;
      PERFORM public.produce_try_finish(o.id);
    WHEN 'PAID' THEN
      IF o.status NOT IN ('ACCEPTED', 'DONE') THEN RAISE EXCEPTION 'SALE_ORDER_CLOSED'; END IF;
      IF o.farmer_paid_at IS NULL THEN
        v_method := public.produce_payment_method(p ->> 'payment_method');
        UPDATE public.produce_orders SET farmer_paid_at = now(), payment_method = v_method, updated_at = now() WHERE id = o.id;
        INSERT INTO public.financial_transactions (farmer_id, tenant_id, transaction_type, category, amount, currency, transaction_date, land_id, crop_name, payment_method, entry_source, source_kind, source_id)
        VALUES (o.farmer_id, i.tenant_id, 'income', 'produce_sale', o.amount, o.currency, public.farm_services_today(), i.land_id, (SELECT c.value FROM public.crops c WHERE c.id = o.crop_id), v_method, 'harvest_sale', 'PRODUCE_ORDER', o.id)
        ON CONFLICT (farmer_id, source_kind, source_id) WHERE source_id IS NOT NULL DO NOTHING;
        PERFORM public.produce_try_finish(o.id);
      END IF;
    WHEN 'RATE' THEN
      IF o.farmer_rated_at IS NOT NULL OR NOT (o.status = 'DONE' OR (o.status = 'ACCEPTED' AND o.farmer_given_at IS NOT NULL)) THEN RAISE EXCEPTION 'SALE_RATING_CLOSED'; END IF;
      SELECT * INTO v_rate FROM public.farm_service_rating_input(p, 'FARMER_TO_CUSTOMER');
      UPDATE public.produce_orders SET customer_rating = v_rate.stars, customer_tags = v_rate.tags, farmer_rated_at = now(), updated_at = now() WHERE id = o.id;
    ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID';
  END CASE;
  RETURN public.produce_my_sale();
END
$function$;

-- ================================================================ the customer books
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
  IF NOT FOUND THEN RETURN jsonb_build_object('is_set', false, 'agreed', public.produce_terms_state(v_me, 'CUSTOMER'), 'items', '[]'::jsonb); END IF;
  -- his own goods come apart: he sees that they are shown, and cannot order them
  RETURN (
    WITH near AS (
      SELECT x.farmer_id = v_me AS own, x.d, x.created_at, jsonb_build_object(
             'id', x.id, 'crop_id', x.crop_id, 'goods', public.produce_goods_card(x.goods_code), 'group', coalesce((SELECT g.group_key FROM public.produce_goods g WHERE g.code = x.goods_code), (SELECT r.group_key FROM public.produce_rule(x.crop_id) r)), 'unit_code', x.unit_code, 'base', u.base, 'base_per_unit', x.base_per_unit,
             'left', floor(x.stock_base / x.base_per_unit * 100) / 100, 'stock_base', x.stock_base, 'price', x.price, 'currency', x.currency, 'sells_loose', x.sells_loose, 'ready_on', x.ready_on,
             'pickup', x.pickup, 'delivery', x.delivery, 'place', x.stall_place, 'sale', jsonb_build_object('weekdays', to_jsonb(x.weekdays), 'from', to_char(x.start_time, 'HH24:MI'), 'to', to_char(x.end_time, 'HH24:MI')), 'distance_km', greatest(1, ceil(x.d))::integer,
             'score', public.produce_score(x.farmer_id, x.id), 'farmer_score', public.produce_score(x.farmer_id)) AS card
        FROM (SELECT i.*, s.place_name AS stall_place, s.weekdays, s.start_time, s.end_time, public.geo_distance_km(s.lat, s.lon, v_reach.lat, v_reach.lon) AS d
                FROM public.produce_items i
                -- only while the farmer's sale is open; the customer comes to that place
                JOIN public.produce_stalls s ON s.farmer_id = i.farmer_id AND s.is_open AND (s.rest_until IS NULL OR s.rest_until < public.farm_services_today())
                JOIN public.farmers f  ON f.id = i.farmer_id AND f.is_active
                JOIN public.accounts a ON a.id = i.farmer_id AND a.status = 'ACTIVE'
               WHERE i.status = 'LIVE'
                 AND s.lat BETWEEN v_reach.lat - v_reach.radius_km / 110.0 AND v_reach.lat + v_reach.radius_km / 110.0
                 AND public.geo_distance_km(s.lat, s.lon, v_reach.lat, v_reach.lon) <= v_reach.radius_km
                 AND NOT public.produce_blocked(i.farmer_id, v_me)
                 -- something that can be ordered is left: one unit, or anything at all when sold loose
                 AND i.stock_base >= CASE WHEN i.sells_loose THEN 1 ELSE i.base_per_unit END
                 AND i.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(i.crop_id, i.goods_code))
               ORDER BY d LIMIT (v_pol ->> 'list_limit')::integer) x
        JOIN public.produce_units u ON u.code = x.unit_code)
    SELECT jsonb_build_object('is_set', true, 'horizon_days', (v_pol ->> 'horizon_days')::integer, 'booking_days', (v_pol ->> 'booking_days')::integer, 'agreed', public.produce_terms_state(v_me, 'CUSTOMER'),
      'items', coalesce((SELECT jsonb_agg(n.card ORDER BY n.d, n.created_at DESC) FROM near n WHERE NOT n.own), '[]'::jsonb),
      'mine',  coalesce((SELECT jsonb_agg(n.card ORDER BY n.d, n.created_at DESC) FROM near n WHERE n.own), '[]'::jsonb)));
END
$function$;

/* Books goods, fixed at once: {id, item_id, loose, quantity, way, needed_on, seen_price}. The price is the server's. */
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
  s       public.produce_stalls%ROWTYPE;
  v_done  boolean;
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

  PERFORM public.produce_need_terms(v_me, 'CUSTOMER');
  IF public.produce_customer_rest(v_me) IS NOT NULL THEN RAISE EXCEPTION 'SALE_MISSED_TOO_OFTEN'; END IF;
  SELECT r.radius_km, v.name, v.center_lat AS lat, v.center_lon AS lon INTO v_reach
    FROM public.account_reach_settings r JOIN public.villages v ON v.id = r.base_village_id WHERE r.account_id = v_me AND r.role = 'CUSTOMER';
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_AREA_NEEDED'; END IF;
  SELECT x.* INTO i FROM public.produce_items x
    JOIN public.farmers f ON f.id = x.farmer_id AND f.is_active JOIN public.accounts a ON a.id = x.farmer_id AND a.status = 'ACTIVE'
   WHERE x.id = o.item_id AND x.status = 'LIVE' AND x.farmer_id <> v_me
     AND x.confirmed_at >= now() - make_interval(days => 2 * public.produce_ask_days(x.crop_id, x.goods_code))
     FOR UPDATE OF x;
  SELECT * INTO s FROM public.produce_stalls x WHERE x.farmer_id = i.farmer_id AND x.is_open AND (x.rest_until IS NULL OR x.rest_until < public.farm_services_today());
  v_km := public.geo_distance_km(s.lat, s.lon, v_reach.lat, v_reach.lon);
  -- goods outside his area, of a closed sale or of somebody who blocked him answer the same as goods that do not exist
  IF i.id IS NULL OR v_km IS NULL OR v_km > v_reach.radius_km OR public.produce_blocked(i.farmer_id, v_me) THEN RAISE EXCEPTION 'SALE_ITEM_NOT_FOUND'; END IF;
  IF (o.way = 'PICKUP' AND NOT i.pickup) OR (o.way = 'DELIVERY' AND NOT i.delivery) OR (v_loose AND NOT i.sells_loose) THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  IF o.needed_on < greatest(i.ready_on, public.farm_services_today()) OR o.needed_on > greatest(i.ready_on, public.farm_services_today()) + (v_pol ->> 'booking_days')::integer
     -- a day on which he sells, and not after his closing time
     OR NOT extract(dow FROM o.needed_on)::smallint = ANY (s.weekdays) OR public.produce_clock() >= o.needed_on + s.end_time THEN RAISE EXCEPTION 'SALE_DATE_INVALID'; END IF;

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

  v_done := EXISTS (SELECT 1 FROM public.produce_orders x WHERE x.customer_id = v_me AND x.status = 'DONE');
  IF (SELECT count(*) FROM public.produce_orders x WHERE x.customer_id = v_me AND (x.status = 'ACCEPTED' OR (x.status = 'ASKED' AND x.created_at > now() - make_interval(hours => (v_pol ->> 'answer_hours')::integer)))) >= (v_pol ->> CASE WHEN v_done THEN 'max_open_orders' ELSE 'new_open_orders' END)::integer
     OR (SELECT count(*) FROM public.produce_orders x WHERE x.customer_id = v_me AND x.created_at > now() - interval '1 day') >= (v_pol ->> CASE WHEN v_done THEN 'max_orders_per_day' ELSE 'new_orders_per_day' END)::integer
     OR EXISTS (SELECT 1 FROM public.produce_orders x WHERE x.customer_id = v_me AND x.item_id = i.id AND x.status = 'ASKED' AND x.created_at > now() - make_interval(hours => (v_pol ->> 'answer_hours')::integer)) THEN
    RAISE EXCEPTION 'SALE_LIMIT_REACHED';
  END IF;
  -- putting goods on sale was the farmer's yes: they are kept aside now
  UPDATE public.produce_items SET stock_base = stock_base - o.base_quantity, updated_at = now() WHERE id = i.id;
  INSERT INTO public.produce_orders (id, item_id, farmer_id, customer_id, crop_id, goods_code, unit_code, quantity, base_quantity, unit_price, amount, currency, way, needed_on, customer_place, distance_km, status, accepted_at, token_no)
  VALUES (o.id, i.id, i.farmer_id, v_me, i.crop_id, i.goods_code, o.unit_code, o.quantity, o.base_quantity, o.unit_price, o.amount, i.currency, o.way, o.needed_on, v_reach.name, greatest(1, ceil(v_km))::integer, 'ACCEPTED', now(), public.produce_next_token(i.farmer_id, o.needed_on));
  RETURN public.produce_my_orders();
END
$function$;

-- ================================================================ a problem, and not dealing with somebody again
/* Reports a problem with a booking; with p_block the two no longer see each other's goods or book. Returns that side's list. */
CREATE OR REPLACE FUNCTION public.produce_report(p_order_id uuid, p_side text, p_reason text, p_block boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me uuid;
  o    public.produce_orders%ROWTYPE;
BEGIN
  IF p_side = 'FARMER' THEN v_me := public.produce_farmer(); ELSIF p_side = 'CUSTOMER' THEN v_me := public.produce_customer(); ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  SELECT * INTO o FROM public.produce_orders x WHERE x.id = p_order_id AND v_me = CASE WHEN p_side = 'FARMER' THEN x.farmer_id ELSE x.customer_id END AND x.accepted_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'SALE_ORDER_NOT_FOUND'; END IF;
  IF NOT coalesce(p_reason, '') = ANY (CASE WHEN p_side = 'FARMER' THEN ARRAY['NOT_PAID', 'ASKED_ADVANCE', 'NUMBER_MISUSE', 'BAD_BEHAVIOUR'] ELSE ARRAY['NOT_THERE', 'GOODS_BAD', 'LESS_WEIGHT', 'PRICE_CHANGED', 'ASKED_ADVANCE', 'NUMBER_MISUSE', 'BAD_BEHAVIOUR'] END) THEN RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('produce_report:' || v_me::text, 0));
  IF NOT EXISTS (SELECT 1 FROM public.produce_reports r WHERE r.order_id = o.id AND r.reporter_id = v_me AND r.reason = p_reason) THEN
    IF (SELECT count(*) FROM public.produce_reports r WHERE r.reporter_id = v_me AND r.created_at > now() - interval '1 day') >= (public.produce_policy() ->> 'reports_per_day')::integer THEN RAISE EXCEPTION 'SALE_LIMIT_REACHED'; END IF;
    INSERT INTO public.produce_reports (order_id, reporter_id, side, reason) VALUES (o.id, v_me, p_side, p_reason);
  END IF;
  IF coalesce(p_block, false) THEN RETURN public.produce_block(p_order_id, p_side, true); END IF;
  RETURN CASE WHEN p_side = 'FARMER' THEN public.produce_my_sale() ELSE public.produce_my_orders() END;
END
$function$;

/* Stops dealing with the other person of a booking, or allows it again. A running booking stays until it is given or cancelled. */
CREATE OR REPLACE FUNCTION public.produce_block(p_order_id uuid, p_side text, p_on boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_me    uuid;
  v_other uuid;
BEGIN
  IF p_side = 'FARMER' THEN v_me := public.produce_farmer(); ELSIF p_side = 'CUSTOMER' THEN v_me := public.produce_customer(); ELSE RAISE EXCEPTION 'SALE_INPUT_INVALID'; END IF;
  SELECT CASE WHEN p_side = 'FARMER' THEN x.customer_id ELSE x.farmer_id END INTO v_other FROM public.produce_orders x
   WHERE x.id = p_order_id AND v_me = CASE WHEN p_side = 'FARMER' THEN x.farmer_id ELSE x.customer_id END;
  IF v_other IS NULL THEN RAISE EXCEPTION 'SALE_ORDER_NOT_FOUND'; END IF;
  IF coalesce(p_on, true) THEN
    INSERT INTO public.account_blocks (account_id, blocked_id) VALUES (v_me, v_other)
    ON CONFLICT (account_id, blocked_id) DO UPDATE SET lifted_at = NULL, created_at = CASE WHEN account_blocks.lifted_at IS NULL THEN account_blocks.created_at ELSE now() END;
  ELSE
    UPDATE public.account_blocks SET lifted_at = now() WHERE account_id = v_me AND blocked_id = v_other AND lifted_at IS NULL;
  END IF;
  RETURN CASE WHEN p_side = 'FARMER' THEN public.produce_my_sale() ELSE public.produce_my_orders() END;
END
$function$;

-- ================================================================ who may call what
DO $do$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
              'produce_clock','produce_terms_state','produce_need_terms','produce_blocked','produce_next_token','produce_customer_rest','produce_stall_card','produce_may_miss','produce_order_card','produce_item_card','produce_close_silent','market_terms_keep',
              'produce_terms','produce_agree','produce_my_sale','produce_stall_save','produce_stall_open','produce_item_add','produce_order_farmer','produce_near','produce_order_create','produce_report','produce_block')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
    IF f.proname IN ('produce_terms','produce_agree','produce_my_sale','produce_stall_save','produce_stall_open','produce_item_add','produce_order_farmer','produce_near','produce_order_create','produce_report','produce_block') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', f.sig);
    END IF;
  END LOOP;
END
$do$;
NOTIFY pgrst, 'reload schema';
