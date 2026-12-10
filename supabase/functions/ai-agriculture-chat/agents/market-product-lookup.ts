// MARKET PRODUCT LOOKUP - Ingredient → Brand Name Resolver

import { SupabaseClient } from 'npm:@supabase/supabase-js@2.57.2';

// CACHE - 6-hour TTL ingredient→product cache

interface CacheEntry {
  products: string[];
  expiresAt: number;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const ingredientProductCache = new Map<string, CacheEntry>();

function getCacheKey(ingredient: string, crop: string): string {
  return `${ingredient.toLowerCase().trim()}::${crop.toLowerCase().trim()}`;
}

function getFromCache(key: string): string[] | null {
  const entry = ingredientProductCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ingredientProductCache.delete(key);
    return null;
  }
  return entry.products;
}

function setCache(key: string, products: string[]): void {
  ingredientProductCache.set(key, {
    products,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
  // Limit cache size
  if (ingredientProductCache.size > 200) {
    const oldestKey = ingredientProductCache.keys().next().value;
    if (oldestKey) ingredientProductCache.delete(oldestKey);
  }
}

// INGREDIENT KEYWORD EXTRACTION

// Extract the primary ingredient keyword from a full ingredient string.
export function extractIngredientKeyword(activeIngredient: string): string {
  // Kept for callers/tests that expect the first word (cache keys, logs).
  return extractIngredientTokens(activeIngredient)[0] || '';
}

/**
 * 2026-09-06 — EXACT-INGREDIENT MATCHING. Live trace_mtppdk03_ysulhl offered
 * "Potash, Gromor NPK" for `Potassium Sulphate (foliar)`: the old matcher used
 * only the FIRST word ("potassium"), so muriate of potash (KCl) and NPK blends
 * matched a foliar sulphate. A product must contain EVERY chemical token of the
 * rule's active ingredient. Percentages, formulation codes and parenthetical
 * notes ("(foliar)", "(ZnSO4)") are stripped; British/US spellings are folded.
 */
const _INGREDIENT_STOP = new Set(['of','and','the','foliar','soil','basal','drench','spray','granular','organic','technical']);
function _foldSpelling(w: string): string {
  return w.toLowerCase()
    .replace(/sulphate/g, 'sulfate').replace(/sulphur/g, 'sulfur')
    .replace(/hydrochloride/g, 'hcl').replace(/[^a-z0-9]/g, '');
}
export function extractIngredientTokens(activeIngredient: string): string[] {
  if (!activeIngredient || typeof activeIngredient !== 'string') return [];
  const cleaned = activeIngredient
    .replace(/\([^)]*\)/g, ' ')                                    // parenthetical notes
    .replace(/\d+\.?\d*\s*%/g, ' ')                                 // percentages
    .replace(/\b(EC|SC|SL|WP|WG|SP|SG|GR|FS|CS|SE|EW|OD|ZC|G|DP|WDG)\b/gi, ' ') // formulation codes
    .replace(/[+/,]/g, ' ');
  return Array.from(new Set(
    cleaned.split(/\s+/).map(_foldSpelling).filter((w) => w.length > 2 && !_INGREDIENT_STOP.has(w)),
  ));
}
/** Pack/grade descriptors, not identity: removed before comparison. */
const _NON_IDENTIFYING = new Set(['monohydrate','heptahydrate','pentahydrate','dihydrate','hydrate','anhydrous','hydrated','pure','tech','technical','grade','powder','granules','crystal','crystals']);

/** The ingredient entry a product is actually sold as: highest declared percentage, else the first. */
function _principalIngredientText(payload: unknown): string {
  if (payload == null) return '';
  try {
    const list = typeof payload === 'string' ? JSON.parse(payload) : payload;
    if (Array.isArray(list) && list.length) {
      const best = [...list].sort((a, b) => Number(b?.percentage ?? 0) - Number(a?.percentage ?? 0))[0];
      return _foldSpelling(JSON.stringify(best ?? list[0]));
    }
    return _foldSpelling(JSON.stringify(list));
  } catch { return _foldSpelling(String(payload)); }
}

/**
 * True when the product is the same input the rule names. (Re-applied 2026-09-16: this fix was pushed on
 * 2026-09-08 and reverted by the 2026-09-12 regeneration of this file; brand suggestions vanished again.)
 * Both sides are spelling-folded, so a payload written "Sulphur 90% WDG" is comparable with a rule written
 * "Sulphur 80% WG". Identity = every token after removing pack descriptors (monohydrate, grade, …), so
 * "Zinc Sulphate Monohydrate" finds "Zinc Sulphate 21%". At least one identifying token must appear in what
 * the product IS SOLD AS — its name (declared percentages only as a fallback) — so a trace nutrient (the 13%
 * sulphur inside a magnesium fertiliser) never answers "which sulphur product do I buy". The salt is often only
 * in the name (payloads store nutrient + formula, e.g. Zinc + ZnSO4.7H2O), so callers should pass the name.
 */
export function productMatchesIngredient(activeIngredientsPayload: unknown, tokens: string[], productName = ''): boolean {
  if (!tokens.length) return false;
  let payloadHay = '';
  try { payloadHay = _foldSpelling(typeof activeIngredientsPayload === 'string' ? activeIngredientsPayload : JSON.stringify(activeIngredientsPayload ?? '')); } catch { payloadHay = ''; }
  const nameHay = _foldSpelling(productName || '');
  const principalHay = nameHay || _principalIngredientText(activeIngredientsPayload);
  const fullHay = `${nameHay}${payloadHay}`;
  if (!principalHay && !fullHay) return false;
  const folded = tokens.map((t) => _foldSpelling(t)).filter(Boolean);
  const identifying = folded.filter((t) => !_NON_IDENTIFYING.has(t));
  const required = identifying.length ? identifying : folded;
  if (!required.length) return false;
  if (!required.every((t) => fullHay.includes(t))) return false;
  return required.some((t) => principalHay.includes(t));
}

// MAIN LOOKUP FUNCTION

export interface MarketProductResult {
  found: boolean;
  products: string[];        // Brand names e.g. ["Dursban 20 EC", "Lorsban 20 EC"]
  ingredient: string;        // Original ingredient string
  source: 'cache' | 'db' | 'fallback';
}

export type MarketProductMemo = Map<string, Promise<MarketProductResult>>;

/** Request-local promise memo. The caller owns the Map, so results cannot leak
 * across requests while duplicate formatter/fallback lookups coalesce. */
export function lookupMarketProductsMemoized(
  memo: MarketProductMemo,
  supabase: SupabaseClient,
  activeIngredient: string,
  cropCode: string,
): Promise<MarketProductResult> {
  const key = `${activeIngredient.trim().toLowerCase()}::${cropCode.trim().toLowerCase()}`;
  const existing = memo.get(key);
  if (existing) return existing;
  const pending = lookupMarketProducts(supabase, activeIngredient, cropCode);
  memo.set(key, pending);
  return pending;
}

// Look up market product brand names for a given active ingredient and crop.
/**
 * 2026-09-09 — PRODUCT DETAILS for the advisor card's collapsed "available in the market" section.
 * Same exact-ingredient matching as lookupMarketProducts, but returns the row fields the UI shows
 * (brand, company, pack sizes, image). Images live in master_products.images (admin uploads them to the
 * `product-images` bucket); a product with no image renders as a name-only row — never a placeholder claim.
 */
export interface MarketProductDetail { name: string; brand: string | null; company: string | null; pack_sizes: string | null; image_url: string | null; product_id: string | null; label: string | null;
  /** 2026-12-10 — set only when the farmer's tenant sells this master product (public.products row of that tenant). */
  tenant_product_id?: string | null; price?: number | null; unit?: string | null; }

/** What a tenant lets its farmers see in the chat catalogue. Read from tenants.settings.product_catalogue_mode;
 *  anything else (or no setting) means 'all'. */
export type CatalogueMode = 'all' | 'own_first' | 'own_only';
export function readCatalogueMode(settings: unknown): CatalogueMode {
  const v = (settings as any)?.product_catalogue_mode;
  return v === 'own_first' || v === 'own_only' ? v : 'all';
}
/**
 * 2026-12-10 — TENANT CATALOGUE MODE. The brain has already chosen the ingredient; this only decides which
 * brands of that same ingredient the farmer sees. `own` holds the ids the tenant sells.
 *   all       → every matching product, order unchanged
 *   own_first → the tenant's products first, then the others (order inside each group unchanged)
 *   own_only  → only the tenant's products; none → empty list (the advice still names the ingredient)
 * It never adds a product, so it can never show a different ingredient.
 */
export function applyCatalogueMode<T extends { id?: unknown }>(matched: T[], own: Set<string>, mode: CatalogueMode): T[] {
  if (mode === 'all') return matched;
  const mine = matched.filter((p) => own.has(String(p?.id)));
  if (mode === 'own_only') return mine;
  return [...mine, ...matched.filter((p) => !own.has(String(p?.id)))];
}
/**
 * 2026-09-11 — FIX (Lovable issue 2): the previous version selected `company_name`, `pack_sizes`, `is_active` —
 * none exist on master_products — so PostgREST returned an error on every call and the catch returned [] silently.
 * Real columns: company_id → master_companies.name · available_pack_sizes (jsonb) · status ('active') ·
 * ai_recommendable · images (jsonb, admin upload shape) · label_<lang> where authored.
 */
export async function lookupMarketProductDetails(
  supabase: SupabaseClient,
  activeIngredient: string,
  lang?: string,
  limit = 6,
  tenantId?: string | null,
): Promise<MarketProductDetail[]> {
  if (!activeIngredient || !supabase) return [];
  const tokens = extractIngredientTokens(activeIngredient);
  if (tokens.length === 0) return [];
  try {
    const { data, error } = await supabase.from('master_products')
      .select('id, name, brand, company_id, active_ingredients, available_pack_sizes, images, status, ai_recommendable, label_hi, label_mr, translations')
      .eq('status', 'active').limit(500);
    if (error) throw new Error(error.message);
    const allMatched = (data || []).filter((p: any) => p?.ai_recommendable !== false && productMatchesIngredient(p?.active_ingredients, tokens, p?.name || p?.brand || ''));
    // 2026-12-10 — the farmer's tenant: which of these it sells (id, price, unit) and its catalogue mode.
    // A failed read falls back to the previous behaviour (all products, none buyable); it never blocks the answer.
    const tenantProduct = new Map<string, { id: string; price: number | null; unit: string | null }>();
    let mode: CatalogueMode = 'all';
    if (tenantId && allMatched.length) {
      try {
        const [{ data: trow, error: tErr }, { data: own, error: oErr }] = await Promise.all([
          supabase.from('tenants').select('settings').eq('id', tenantId).maybeSingle(),
          supabase.from('products').select('id, master_product_id, price_per_unit, unit_type')
            .eq('tenant_id', tenantId).eq('is_active', true).in('master_product_id', allMatched.map((p: any) => p.id)),
        ]);
        if (tErr || oErr) throw new Error((tErr ?? oErr)!.message);
        mode = readCatalogueMode(trow?.settings);
        for (const r of (own || [])) {
          if (!r?.master_product_id || tenantProduct.has(String(r.master_product_id))) continue;
          const price = Number(r.price_per_unit);
          tenantProduct.set(String(r.master_product_id), { id: String(r.id), price: Number.isFinite(price) && price > 0 ? price : null, unit: r.unit_type ?? null });
        }
      } catch (e) { console.warn(`[MarketProductLookup] tenant catalogue read failed: ${(e as Error)?.message ?? e}`); mode = 'all'; tenantProduct.clear(); }
    }
    const matched = applyCatalogueMode(allMatched, new Set(tenantProduct.keys()), mode).slice(0, limit);
    if (allMatched.length && matched.length === 0) { console.log(`[MarketProductLookup] details: mode=${mode}, tenant sells none of ${allMatched.length} matching products`); return []; }
    if (matched.length === 0) { console.log(`[MarketProductLookup] details: 0 of ${(data || []).length} products match tokens [${tokens.join(',')}]`); return []; }
    // company names in one query
    const companyIds = Array.from(new Set(matched.map((p: any) => p?.company_id).filter(Boolean)));
    const companyName = new Map<string, string>();
    if (companyIds.length) {
      const { data: cos, error: cErr } = await supabase.from('master_companies').select('id, name').in('id', companyIds);
      if (cErr) console.warn(`[MarketProductLookup] company lookup failed: ${cErr.message}`);
      for (const c of (cos || [])) if (c?.id) companyName.set(String(c.id), String(c.name ?? ''));
    }
    const langKey = String(lang || '').toLowerCase();
    return matched.map((p: any) => {
      let image: string | null = null;
      try {
        const imgs = Array.isArray(p?.images) ? p.images : (typeof p?.images === 'string' ? JSON.parse(p.images) : []);
        const primary = imgs.find((i: any) => i?.is_primary) ?? imgs[0];
        image = primary?.url ?? null;
      } catch { image = null; }
      const packs = Array.isArray(p?.available_pack_sizes) && p.available_pack_sizes.length
        ? p.available_pack_sizes.map((x: any) => typeof x === 'string' ? x : (x?.size ?? x?.label ?? JSON.stringify(x))).join(', ') : null;
      // a translated label when the DB has one for this language (label_<lang> column or translations jsonb) — never machine-made here
      const label = (langKey && (p?.[`label_${langKey}`] || p?.translations?.[langKey]?.name)) || null;
      return { name: String(p?.name ?? p?.brand ?? ''), brand: p?.brand ?? null, company: companyName.get(String(p?.company_id)) ?? null,
        pack_sizes: packs, image_url: image, product_id: p?.id ?? null, label,
        tenant_product_id: tenantProduct.get(String(p?.id))?.id ?? null,
        price: tenantProduct.get(String(p?.id))?.price ?? null, unit: tenantProduct.get(String(p?.id))?.unit ?? null };
    }).filter((x: MarketProductDetail) => x.name);
  } catch (e) {
    console.warn(`[MarketProductLookup] details failed: ${(e as Error)?.message ?? e}`);
    return [];
  }
}

export async function lookupMarketProducts(
  supabase: SupabaseClient,
  activeIngredient: string,
  cropCode: string
): Promise<MarketProductResult> {
  if (!activeIngredient || !supabase) {
    return { found: false, products: [], ingredient: activeIngredient || '', source: 'fallback' };
  }

  const keyword = extractIngredientKeyword(activeIngredient);
  if (!keyword) {
    return { found: false, products: [], ingredient: activeIngredient, source: 'fallback' };
  }

  const cacheKey = getCacheKey(keyword, cropCode || 'ALL');

  // Check cache first
  const cached = getFromCache(cacheKey);
  if (cached !== null) {
    console.log(`[MarketProductLookup] Cache hit for ${keyword}/${cropCode}: ${cached.length} products`);
    return { found: cached.length > 0, products: cached, ingredient: activeIngredient, source: 'cache' };
  }

  try {
    // Phase G — G5: PostgREST cannot apply `ilike` to a `jsonb::text` cast
    const cropNorm = (cropCode || '').toUpperCase().replace(/[_\s-]+/g, '');

    const { data, error } = await supabase
      .from('master_products')
      .select('name, brand, active_ingredients, suitable_crops, ai_metadata, effectiveness_rating')
      .eq('ai_recommendable', true)
      .eq('status', 'active')
      .order('effectiveness_rating', { ascending: false })
      .limit(500);

    if (error) {
      console.warn(`[MarketProductLookup] DB error: ${error.message}`);
      setCache(cacheKey, []);
      return { found: false, products: [], ingredient: activeIngredient, source: 'fallback' };
    }

    // In-memory scan over active_ingredients JSONB payload (any shape).
    // 2026-09-06 — ALL ingredient tokens must match (see extractIngredientTokens).
    const _tokens = extractIngredientTokens(activeIngredient);
    const keywordLc = keyword.toLowerCase();
    const ingredientMatched = (data || []).filter((p: any) => productMatchesIngredient(p?.active_ingredients, _tokens.length ? _tokens : [keywordLc], p?.name || p?.brand || ''));

    if (ingredientMatched.length === 0) {
      console.log(`[MarketProductLookup] No products found for ingredient "${keyword}"`);
      setCache(cacheKey, []);
      return { found: false, products: [], ingredient: activeIngredient, source: 'fallback' };
    }

    // Filter by crop (in-memory for flexible matching)
    const cropFiltered = cropNorm
      ? ingredientMatched.filter((p: any) => {
          const crops = p.suitable_crops || [];
          return crops.includes('ALL_CROPS') ||
            crops.some((c: string) => c.toUpperCase().replace(/[_\s-]+/g, '').includes(cropNorm));
        })
      : ingredientMatched;

    const candidates = cropFiltered.length > 0 ? cropFiltered : ingredientMatched; // fallback to all crops

    // Extract brand names, split "/" delimiter, flatten, dedupe
    const brandNames: string[] = [];
    for (const product of candidates) {
      // First check ai_metadata.brand_examples
      const brandExamples = product.ai_metadata?.brand_examples;
      if (Array.isArray(brandExamples)) {
        for (const b of brandExamples) {
          if (b && !brandNames.includes(b)) brandNames.push(b);
        }
      }
      // Then split brand field
      if (product.brand) {
        const parts = product.brand.split('/').map((s: string) => s.trim()).filter(Boolean);
        for (const p of parts) {
          if (p && !brandNames.includes(p)) brandNames.push(p);
        }
      }
      if (brandNames.length >= 3) break; // max 3
    }

    const result = brandNames.slice(0, 3);
    setCache(cacheKey, result);

    console.log(`[MarketProductLookup] Found ${result.length} products for ${keyword}/${cropCode}: ${result.join(', ')}`);
    return { found: result.length > 0, products: result, ingredient: activeIngredient, source: 'db' };

  } catch (err) {
    console.error(`[MarketProductLookup] Unexpected error:`, err);
    setCache(cacheKey, []);
    return { found: false, products: [], ingredient: activeIngredient, source: 'fallback' };
  }
}

// Format market products for display in farmer response.
export function formatMarketProducts(
  products: string[],
  language: string
): string {
  if (!products || products.length === 0) {
    const fallbacks: Record<string, string> = {
      mr: '📦 स्थानिक उपलब्ध फॉर्म्युलेशन तपासा',
      hi: '📦 स्थानीय उपलब्ध फॉर्मूलेशन जांचें',
      en: '📦 Check locally available formulation'
    };
    return fallbacks[language] || fallbacks.en;
  }

  const labels: Record<string, string> = {
    mr: '📦 बाजारात उपलब्ध',
    hi: '📦 बाज़ार में उपलब्ध',
    en: '📦 Available in market'
  };

  const label = labels[language] || labels.en;
  return `${label}: ${products.join(', ')}`;
}
