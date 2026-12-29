# Archived comments - `supabase/functions/ai-agriculture-chat/agents/market-product-lookup.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 197, above: `const tenantProduct = new Map<string, { id: string; price: number | null; unit: string | null }>();`

```text
    // 2026-12-10 — the farmer's tenant: which of these it sells (id, price, unit) and its catalogue mode.
    // A failed read falls back to the previous behaviour (all products, none buyable); it never blocks the answer.
```

### Line 175, above: `export async function lookupMarketProductDetails(`

```text
/**
 * 2026-09-11 — FIX (Lovable issue 2): the previous version selected `company_name`, `pack_sizes`, `is_active` —
 * none exist on master_products — so PostgREST returned an error on every call and the catch returned [] silently.
 * Real columns: company_id → master_companies.name · available_pack_sizes (jsonb) · status ('active') ·
 * ai_recommendable · images (jsonb, admin upload shape) · label_<lang> where authored.
 */
```

### Line 161, above: `export function applyCatalogueMode<T extends { id?: unknown }>(matched: T[], own: Set<string>, mode: Catalogue`

```text
/**
 * 2026-12-10 — TENANT CATALOGUE MODE. The brain has already chosen the ingredient; this only decides which
 * brands of that same ingredient the farmer sees. `own` holds the ids the tenant sells.
 *   all       → every matching product, order unchanged
 *   own_first → the tenant's products first, then the others (order inside each group unchanged)
 *   own_only  → only the tenant's products; none → empty list (the advice still names the ingredient)
 * It never adds a product, so it can never show a different ingredient.
 */
```

### Line 143, above: `export interface MarketProductDetail { name: string; brand: string | null; company: string | null; pack_sizes:`

```text
// Look up market product brand names for a given active ingredient and crop.
/**
 * 2026-09-09 — PRODUCT DETAILS for the advisor card's collapsed "available in the market" section.
 * Same exact-ingredient matching as lookupMarketProducts, but returns the row fields the UI shows
 * (brand, company, pack sizes, image). Images live in master_products.images (admin uploads them to the
 * `product-images` bucket); a product with no image renders as a name-only row — never a placeholder claim.
 */
```

### Line 90, above: `export function productMatchesIngredient(activeIngredientsPayload: unknown, tokens: string[], productName = ''`

```text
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
```

### Line 49, above: `const _INGREDIENT_STOP = new Set(['of','and','the','foliar','soil','basal','drench','spray','granular','organi`

```text
/**
 * 2026-09-06 — EXACT-INGREDIENT MATCHING. Live trace_mtppdk03_ysulhl offered
 * "Potash, Gromor NPK" for `Potassium Sulphate (foliar)`: the old matcher used
 * only the FIRST word ("potassium"), so muriate of potash (KCl) and NPK blends
 * matched a foliar sulphate. A product must contain EVERY chemical token of the
 * rule's active ingredient. Percentages, formulation codes and parenthetical
 * notes ("(foliar)", "(ZnSO4)") are stripped; British/US spellings are folded.
 */
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 257, above: `const _tokens = extractIngredientTokens(activeIngredient);`

```text
    // In-memory scan over active_ingredients JSONB payload (any shape).
    // 2026-09-06 — ALL ingredient tokens must match (see extractIngredientTokens).
```
