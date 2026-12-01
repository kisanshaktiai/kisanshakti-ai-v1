import React from 'react';
import { 
  Leaf, 
  FlaskConical, 
  Bug, 
  Sparkles, 
  Droplets,
  Clock,
  CloudRain,
  Shield,
  IndianRupee,
  AlertTriangle,
  Users
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLanguageStore } from '@/stores/languageStore';
import { useTranslation } from 'react-i18next';

interface ProductRecommendation {
  product_name: string;
  product_type?: string;
  active_ingredient?: string;
  chemical_class?: string;
  regulatory_status?: 'approved' | 'restricted' | 'banned' | 'organic';
  organic_alternative?: string;
  dosage_reasoning?: string;
  dose_per_acre?: string;
  application_method?: string;
  precautions?: string;
  weather_conditions?: string;
  price_estimate?: number;
  phi_days?: number;
  timing?: string;
  brand?: string;
}

interface ProductRecommendationCardProps {
  products: ProductRecommendation[];
  landAreaAcres?: number;
  laborCost?: number;
  // NEW: Actual labor breakdown from backend
  laborDays?: number;         // Total labor days calculated
  laborWorkers?: number;      // Number of workers
  laborDaysPerAcre?: number;  // Days per acre
  laborDailyWage?: number;    // Daily wage rate used
  laborDescription?: string;  // Description of labor work
}

// Product type translations for localization
const PRODUCT_TYPE_TRANSLATIONS: Record<string, Record<string, string>> = {
  organic: { en: 'Organic', hi: 'जैविक', mr: 'सेंद्रिय', pa: 'ਜੈਵਿਕ', ta: 'இயற்கை' },
  growth_promoter: { en: 'Growth Booster', hi: 'ग्रोथ बूस्टर', mr: 'वाढ वर्धक', pa: 'ਵਿਕਾਸ ਵਧਾਉਣ ਵਾਲਾ', ta: 'வளர்ச்சி ஊக்கி' },
  fertilizer: { en: 'Fertilizer', hi: 'खाद', mr: 'खत', pa: 'ਖਾਦ', ta: 'உரம்' },
  pesticide: { en: 'Pesticide', hi: 'कीटनाशक', mr: 'कीटकनाशक', pa: 'ਕੀਟਨਾਸ਼ਕ', ta: 'பூச்சிக்கொல்லி' },
  fungicide: { en: 'Fungicide', hi: 'फफूंदनाशक', mr: 'बुरशीनाशक', pa: 'ਉੱਲੀਨਾਸ਼ਕ', ta: 'பூஞ்சை எதிர்ப்பான்' },
  bio_fertilizer: { en: 'Bio-Fertilizer', hi: 'जैव खाद', mr: 'जैव खत', pa: 'ਜੈਵਿਕ ਖਾਦ', ta: 'உயிர் உரம்' },
  seed_treatment: { en: 'Seed Treatment', hi: 'बीज उपचार', mr: 'बीज प्रक्रिया', pa: 'ਬੀਜ ਇਲਾਜ', ta: 'விதை சிகிச்சை' },
};

// Common product name translations
const PRODUCT_NAME_TRANSLATIONS: Record<string, Record<string, string>> = {
  urea: { en: 'Urea', hi: 'यूरिया', mr: 'युरिया', pa: 'ਯੂਰੀਆ', ta: 'யூரியா' },
  dap: { en: 'DAP', hi: 'डीएपी', mr: 'डीएपी', pa: 'ਡੀਏਪੀ', ta: 'டிஏபி' },
  mop: { en: 'MOP', hi: 'एमओपी', mr: 'एमओपी', pa: 'ਐਮਓਪੀ', ta: 'எம்ஓபி' },
  fym: { en: 'Farm Yard Manure', hi: 'गोबर की खाद', mr: 'शेणखत', pa: 'ਗੋਬਰ ਖਾਦ', ta: 'தொழு உரம்' },
  vermicompost: { en: 'Vermicompost', hi: 'केंचुआ खाद', mr: 'गांडूळ खत', pa: 'ਕੇਂਚੂਆ ਖਾਦ', ta: 'மண்புழு உரம்' },
  neem_oil: { en: 'Neem Oil', hi: 'नीम का तेल', mr: 'कडुनिंबाचे तेल', pa: 'ਨਿੰਮ ਦਾ ਤੇਲ', ta: 'வேப்ப எண்ணெய்' },
  trichoderma: { en: 'Trichoderma', hi: 'ट्राइकोडर्मा', mr: 'ट्रायकोडर्मा', pa: 'ਟ੍ਰਾਈਕੋਡਰਮਾ', ta: 'டிரைக்கோடெர்மா' },
  pseudomonas: { en: 'Pseudomonas', hi: 'स्यूडोमोनास', mr: 'स्यूडोमोनास', pa: 'ਸੂਡੋਮੋਨਾਸ', ta: 'சூடோமோனாஸ்' },
  jeevamrut: { en: 'Jeevamrut', hi: 'जीवामृत', mr: 'जीवामृत', pa: 'ਜੀਵਾਮ੍ਰਿਤ', ta: 'ஜீவாம்ருதம்' },
  humic_acid: { en: 'Humic Acid', hi: 'ह्यूमिक एसिड', mr: 'ह्युमिक आम्ल', pa: 'ਹਿਊਮਿਕ ਐਸਿਡ', ta: 'ஹியூமிக் அமிலம்' },
  seaweed: { en: 'Seaweed Extract', hi: 'समुद्री शैवाल', mr: 'सीव्हीड अर्क', pa: 'ਸਮੁੰਦਰੀ ਸ਼ੈਵਾਲ', ta: 'கடல்பாசி சாறு' },
};

// APPLICATION METHOD TRANSLATIONS - Show correct method for each input type
const APPLICATION_METHOD_TRANSLATIONS: Record<string, Record<string, string>> = {
  // Seed treatment methods
  seed_coating: { en: 'Seed Coating (Dry)', hi: 'बीज लेप (सूखा)', mr: 'बियाणे लेपन (कोरडे)', pa: 'ਬੀਜ ਲੇਪ' },
  seed_inoculation: { en: 'Bio-Seed Treatment', hi: 'जैविक बीज उपचार', mr: 'जैविक बियाणे उपचार', pa: 'ਜੈਵਿਕ ਬੀਜ ਇਲਾਜ' },
  seed_treatment: { en: 'Seed Treatment', hi: 'बीज उपचार', mr: 'बियाणे प्रक्रिया', pa: 'ਬੀਜ ਉਪਚਾਰ' },
  
  // SOLID FERTILIZER methods - CANNOT be sprayed!
  broadcasting: { en: 'Broadcasting (Spread on soil)', hi: 'मिट्टी पर छिड़काव/बिखेरना', mr: 'मातीवर पसरवणे/विखुरणे', pa: 'ਮਿੱਟੀ ਤੇ ਖਿਲਾਰਨਾ' },
  top_dressing: { en: 'Top Dressing (Surface apply)', hi: 'ऊपरी खाद (सतह पर)', mr: 'वरून खत टाकणे', pa: 'ਉੱਪਰੀ ਖਾਦ' },
  basal_application: { en: 'Basal Application (Mix in soil)', hi: 'पायाभूत खाद (मिट्टी में मिलाएं)', mr: 'पायाभूत खत (मातीत मिसळा)', pa: 'ਮੁੱਢਲੀ ਖਾਦ' },
  soil_application: { en: 'Soil Application (Work into soil)', hi: 'मिट्टी में मिलाएं', mr: 'मातीत मिसळणे', pa: 'ਮਿੱਟੀ ਵਿੱਚ ਮਿਲਾਓ' },
  fertigation: { en: 'Fertigation (Through drip)', hi: 'ड्रिप द्वारा', mr: 'ठिबक द्वारे', pa: 'ਡ੍ਰਿਪ ਰਾਹੀਂ' },
  
  // LIQUID spray methods
  foliar_spray: { en: 'Foliar Spray (On leaves)', hi: 'पत्तों पर छिड़काव', mr: 'पानांवर फवारणी', pa: 'ਪੱਤਿਆਂ ਤੇ ਛਿੜਕਾਅ' },
  spray: { en: 'Spray', hi: 'छिड़काव', mr: 'फवारणी', pa: 'ਛਿੜਕਾਅ' },
  directed_spray: { en: 'Directed Spray (On target)', hi: 'निर्देशित छिड़काव', mr: 'थेट फवारणी', pa: 'ਨਿਰਦੇਸ਼ਿਤ ਛਿੜਕਾਅ' },
  pre_emergence_spray: { en: 'Pre-emergence Spray', hi: 'बुवाई पूर्व छिड़काव', mr: 'पेरणीपूर्व फवारणी', pa: 'ਬਿਜਾਈ ਤੋਂ ਪਹਿਲਾਂ ਛਿੜਕਾਅ' },
  post_emergence_spray: { en: 'Post-emergence Spray', hi: 'बुवाई पश्चात छिड़काव', mr: 'पेरणीनंतर फवारणी', pa: 'ਬਿਜਾਈ ਤੋਂ ਬਾਅਦ ਛਿੜਕਾਅ' },
  
  // Drench/irrigation methods
  drenching: { en: 'Soil Drenching (Pour at roots)', hi: 'जड़ों में डालें', mr: 'आळवणी (मुळ्यांजवळ)', pa: 'ਜੜ੍ਹਾਂ ਵਿੱਚ ਪਾਓ' },
  soil_drenching: { en: 'Root Zone Drench', hi: 'जड़ क्षेत्र में डालें', mr: 'मुळ्यांजवळ आळवणी', pa: 'ਜੜ੍ਹ ਖੇਤਰ ਵਿੱਚ ਪਾਓ' },
  irrigation: { en: 'With Irrigation Water', hi: 'सिंचाई जल के साथ', mr: 'पाण्यासोबत', pa: 'ਸਿੰਚਾਈ ਪਾਣੀ ਨਾਲ' },
  
  // Other methods
  dusting: { en: 'Dusting (Powder form)', hi: 'धूल छिड़काव (पाउडर)', mr: 'धुरळणी (पावडर)', pa: 'ਧੂੜ ਛਿੜਕਾਅ' },
  trap_installation: { en: 'Trap Installation', hi: 'जाल लगाएं', mr: 'सापळे लावणे', pa: 'ਜਾਲ ਲਗਾਓ' },
};

// PRODUCT FORM VALIDATION - Prevent wrong method display
const SOLID_PRODUCTS = ['urea', 'dap', 'mop', 'npk', 'ssp', 'potash', 'fym', 'vermicompost', 'compost', 
  'गांडूळ', 'शेणखत', 'गोबर', 'युरिया', 'यूरिया', 'डीएपी', 'एमओपी', 'केंचुआ', 'खाद', 'lime', 'gypsum'];
const SPRAY_METHODS = ['foliar_spray', 'spray', 'directed_spray', 'pre_emergence_spray', 'post_emergence_spray'];

// Validate and fix application method based on product name
function validateApplicationMethod(productName: string, method: string): string {
  const nameLower = (productName || '').toLowerCase();
  
  // If it's a solid product but method says spray - FIX IT!
  for (const solidProduct of SOLID_PRODUCTS) {
    if (nameLower.includes(solidProduct)) {
      if (SPRAY_METHODS.includes(method)) {
        // Wrong! Solid products cannot be sprayed
        console.warn(`⚠️ Fixed wrong method for ${productName}: ${method} → broadcasting/soil_application`);
        
        // Determine correct method
        if (nameLower.includes('fym') || nameLower.includes('शेणखत') || nameLower.includes('गोबर') || 
            nameLower.includes('vermicompost') || nameLower.includes('गांडूळ') || nameLower.includes('केंचुआ')) {
          return 'basal_application';
        }
        if (nameLower.includes('urea') || nameLower.includes('युरिया') || nameLower.includes('यूरिया')) {
          return 'top_dressing';
        }
        if (nameLower.includes('dap') || nameLower.includes('डीएपी') || 
            nameLower.includes('mop') || nameLower.includes('एमओपी') ||
            nameLower.includes('ssp') || nameLower.includes('npk')) {
          return 'basal_application';
        }
        return 'broadcasting';
      }
    }
  }
  
  return method;
}

// Translate application method to local language
function translateApplicationMethod(method: string, lang: string, productName?: string): string {
  if (!method) return '';
  
  // First validate the method against product name
  const validatedMethod = productName ? validateApplicationMethod(productName, method) : method;
  
  const methodLower = validatedMethod.toLowerCase().replace(/\s+/g, '_');
  
  // Direct match
  if (APPLICATION_METHOD_TRANSLATIONS[methodLower]) {
    return APPLICATION_METHOD_TRANSLATIONS[methodLower][lang] || APPLICATION_METHOD_TRANSLATIONS[methodLower].en || validatedMethod;
  }
  
  // Partial match
  for (const [key, translations] of Object.entries(APPLICATION_METHOD_TRANSLATIONS)) {
    if (methodLower.includes(key) || key.includes(methodLower)) {
      return translations[lang] || translations.en || validatedMethod;
    }
  }
  
  return validatedMethod;
}

// Translate product name to local language
function translateProductName(name: string, lang: string): string {
  if (!name) return '';
  
  const nameLower = name.toLowerCase().replace(/\s+/g, '_');
  
  // Check if it's a known product
  for (const [key, translations] of Object.entries(PRODUCT_NAME_TRANSLATIONS)) {
    if (nameLower.includes(key) || key.includes(nameLower.split('_')[0])) {
      return translations[lang] || translations.en || name;
    }
  }
  
  return name;
}

const productTypeConfig: Record<string, {
  icon: typeof Leaf;
  tile: string;
  chip: string;
  label: Record<string, string>;
}> = {
  organic: { icon: Leaf, tile: 'bg-success/15 text-success', chip: 'border-success/40 bg-success/10 text-success', label: PRODUCT_TYPE_TRANSLATIONS.organic },
  growth_promoter: { icon: Sparkles, tile: 'bg-info/15 text-info', chip: 'border-info/40 bg-info/10 text-info', label: PRODUCT_TYPE_TRANSLATIONS.growth_promoter },
  fertilizer: { icon: FlaskConical, tile: 'bg-warning/15 text-warning', chip: 'border-warning/50 bg-warning/10 text-foreground', label: PRODUCT_TYPE_TRANSLATIONS.fertilizer },
  pesticide: { icon: Bug, tile: 'bg-destructive/10 text-destructive', chip: 'border-destructive/40 bg-destructive/10 text-destructive', label: PRODUCT_TYPE_TRANSLATIONS.pesticide },
  fungicide: { icon: Shield, tile: 'bg-primary/10 text-primary', chip: 'border-primary/40 bg-primary/10 text-primary', label: PRODUCT_TYPE_TRANSLATIONS.fungicide },
  bio_fertilizer: { icon: Leaf, tile: 'bg-success/15 text-success', chip: 'border-success/40 bg-success/10 text-success', label: PRODUCT_TYPE_TRANSLATIONS.bio_fertilizer },
  seed_treatment: { icon: Sparkles, tile: 'bg-info/15 text-info', chip: 'border-info/40 bg-info/10 text-info', label: PRODUCT_TYPE_TRANSLATIONS.seed_treatment },
};

const regulatoryChip: Record<string, string> = {
  approved: 'border-success/40 bg-success/10 text-success',
  restricted: 'border-warning/50 bg-warning/10 text-foreground',
  banned: 'border-destructive/40 bg-destructive/10 text-destructive',
  organic: 'border-success/40 bg-success/10 text-success',
};

const chipBase = 'inline-flex items-center rounded-full border px-2.5 py-0.5 lf-cap font-semibold';
const rupees = (value: number) => `₹${value.toLocaleString('en-IN')}`;

export default function ProductRecommendationCard({ 
  products, 
  landAreaAcres = 1, 
  laborCost = 0,
  laborDays = 0,
  laborWorkers = 0,
  laborDaysPerAcre = 0,
  laborDailyWage = 350,
  laborDescription = ''
}: ProductRecommendationCardProps) {
  const { t } = useTranslation();
  const { currentLanguage } = useLanguageStore();
  const lang = currentLanguage || 'en';

  // Show card if either products or labor cost exists
  const hasProducts = products && products.length > 0;
  const hasLaborCost = laborCost > 0;
  
  if (!hasProducts && !hasLaborCost) return null;

  const getLabel = (labels: Record<string, string>) => labels[lang] || labels.en;
  
  // Translate product name if it's in English but user language is different
  const getLocalizedProductName = (name: string) => {
    if (lang === 'en') return name;
    return translateProductName(name, lang);
  };

  // Calculate total product cost
  const totalProductCost = products.reduce((sum, p) => sum + (p.price_estimate || 0), 0);
  const totalCost = totalProductCost + laborCost;

  const detail = (Icon: typeof Leaf, iconClass: string, label: string, value: React.ReactNode) => (
    <p className="flex items-start gap-2 lf-cap text-muted-foreground">
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)} aria-hidden />
      <span className="min-w-0 break-words"><span className="font-semibold text-foreground">{label}</span> {value}</span>
    </p>
  );

  return (
    <div className="space-y-3">
      {hasProducts && (
        <>
          <h4 className="lf-lab flex items-center gap-2 text-foreground">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden />
            {t('schedule.task_card.recommended_products')}
          </h4>

          <div className="grid gap-3">
            {products.map((product, index) => {
              const config = productTypeConfig[product.product_type] || productTypeConfig.organic;
              const ProductIcon = config.icon;
              // price_estimate already includes land area calculation from backend
              const totalPrice = product.price_estimate || 0;

              return (
                <div key={index} className="space-y-2.5 rounded-2xl border border-border bg-card p-3">
                  {/* Header */}
                  <div className="flex items-start gap-3">
                    <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-2xl', config.tile)}>
                      <ProductIcon className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h5 className="lf-lab break-words text-foreground">{getLocalizedProductName(product.product_name)}</h5>
                      <span className={cn(chipBase, 'mt-1', config.chip)}>{getLabel(config.label)}</span>
                    </div>
                    {totalPrice > 0 && (
                      <div className="shrink-0 text-right">
                        <p className="lf-lab text-primary">{rupees(totalPrice)}</p>
                        <p className="lf-cap text-muted-foreground">{t('schedule.products.approx')}</p>
                      </div>
                    )}
                  </div>

                  {/* Active Ingredient with Chemical Details */}
                  {product.active_ingredient && (
                    <div className="space-y-2 rounded-2xl bg-muted/50 p-3">
                      {detail(FlaskConical, 'text-muted-foreground', t('schedule.products.active_ingredient'), product.active_ingredient)}
                      {(product.chemical_class || product.regulatory_status) && (
                        <div className="flex flex-wrap gap-1.5">
                          {product.chemical_class && <span className={cn(chipBase, 'border-info/40 bg-info/10 text-info')}>{product.chemical_class}</span>}
                          {product.regulatory_status && (
                            <span className={cn(chipBase, regulatoryChip[product.regulatory_status])}>
                              {t(`schedule.products.regulatory.${product.regulatory_status}`, product.regulatory_status)}
                            </span>
                          )}
                        </div>
                      )}
                      {product.dosage_reasoning && <p className="lf-cap text-muted-foreground">{product.dosage_reasoning}</p>}
                    </div>
                  )}

                  {/* Organic Alternative */}
                  {product.organic_alternative && (
                    <p className="flex items-start gap-2 rounded-2xl border border-success/40 bg-success/10 p-2.5 lf-cap text-foreground">
                      <Leaf className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                      <span className="min-w-0 break-words"><span className="font-semibold">{t('schedule.products.organic_alternative')}</span> {product.organic_alternative}</span>
                    </p>
                  )}

                  {/* Dose */}
                  {product.dose_per_acre && detail(Droplets, 'text-info', t('schedule.products.dose'), <>
                    {product.dose_per_acre}
                    {landAreaAcres > 1 && ` × ${landAreaAcres} = ${parseFloat(product.dose_per_acre) * landAreaAcres || product.dose_per_acre}`}
                  </>)}

                  {/* Application Method - TRANSLATED */}
                  {product.application_method && detail(Sparkles, 'text-primary', t('schedule.products.method'), translateApplicationMethod(product.application_method, lang, product.product_name))}

                  {/* Timing */}
                  {product.timing && detail(Clock, 'text-warning', t('schedule.products.timing'), product.timing)}

                  {/* Weather Conditions */}
                  {product.weather_conditions && detail(CloudRain, 'text-info', t('schedule.products.weather'), product.weather_conditions)}

                  {/* Precautions */}
                  {product.precautions && (
                    <p className="flex items-start gap-2 rounded-2xl border border-warning/50 bg-warning/10 p-2.5 lf-cap text-foreground">
                      <Shield className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                      <span className="min-w-0 break-words">{product.precautions}</span>
                    </p>
                  )}

                  {/* PHI Days Warning for Pesticides */}
                  {product.product_type === 'pesticide' && product.phi_days && (
                    <p className="flex items-start gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-2.5 lf-cap font-semibold text-destructive">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span>{t('schedule.products.phi_warning', { days: product.phi_days })}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Labor Cost Section - Enhanced with ACTUAL breakdown */}
      {laborCost > 0 && (
        <div className="space-y-2 rounded-2xl border border-border bg-card p-3">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Users className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="lf-lab text-foreground">{t('schedule.products.labor_cost')}</p>
              <p className="lf-cap break-words text-muted-foreground">{laborDescription || t('schedule.products.labor_basis')}</p>
            </div>
            <p className="lf-lab shrink-0 text-primary">{rupees(laborCost)}</p>
          </div>

          {/* FIXED: Display REALISTIC labor breakdown - Worker × Days model */}
          <div className="space-y-0.5 rounded-2xl bg-muted/50 p-2.5 lf-cap text-muted-foreground">
            {laborDays > 0 && laborWorkers > 0 ? (
              <>
                <p className="font-semibold text-foreground">
                  {t('schedule.products.labor_breakdown', { workers: laborWorkers, days: laborDaysPerAcre || 1, laborDays: laborDays.toFixed(1) })}
                </p>
                <p>{t('schedule.products.labor_rate', { laborDays: laborDays.toFixed(1), wage: laborDailyWage, cost: laborCost.toLocaleString('en-IN') })}</p>
              </>
            ) : (
              // Fallback: Only if no actual data available
              <p>{t('schedule.products.labor_estimate', { wage: laborDailyWage })}</p>
            )}
          </div>
        </div>
      )}

      {/* Total Cost Summary */}
      {totalCost > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary/5 p-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground">
            <IndianRupee className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="lf-lab text-foreground">{t('schedule.products.total_cost')}</p>
            <p className="lf-cap text-muted-foreground">
              {t('schedule.products.total_split', { products: totalProductCost.toLocaleString('en-IN'), labor: laborCost.toLocaleString('en-IN') })}
            </p>
          </div>
          <p className="lf-head shrink-0 text-primary">{rupees(totalCost)}</p>
        </div>
      )}
    </div>
  );
}
