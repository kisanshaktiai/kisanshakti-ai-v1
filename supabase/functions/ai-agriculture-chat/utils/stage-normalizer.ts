/**
 * CHANGE LOG
 * 2026-12-14 UTC — normalizeStageForDB(stage, crop?, cultivationMethod?): with a crop, a stage keeps the name the
 *   crop's own chain gives it (crop_stage_master via stage-knowledge-cache.resolveCropStageName: alias rows follow
 *   canonical_stage_id, other rows keep their name). STAGE_DB_MAP is used only when the crop has no row of that
 *   name. Live 14 Dec: a wheat field at seedling (its own stage, day 10-17) was read as germination, so
 *   germination-only rules (seed treatment, sowing rate) were offered on day 14; cotton/brinjal/tomato/onion/potato
 *   'vegetative', cotton 'boll_development', rice 'seedling', maize/soybean 'emergence' were renamed to stages
 *   those chains do not have. The crop is now passed by every caller that has it.
 * 2026-07-29 10:50 UTC — FIX C1-b: optional trailing `cultivationMethod` on
 *   areStagesCompatible / calculateStageRelevanceScore, forwarded to
 *   stagesEquivalent. Omitted → request-scoped lane (AsyncLocalStorage).
 * ═══════════════════════════════════════════════════════════════════════════

 * CENTRALIZED STAGE NORMALIZER (v2.0.0 — DB stage graph is the only authority)
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * SINGLE SOURCE OF TRUTH for growth stage normalization across:
 * - orchestrator.ts
 * - hypothesis-evaluator.ts
 * - canonical-state-builder.ts
 * - diagnosis-first-generator.ts
 * 
 * INVARIANTS:
 * - All stage normalization MUST go through this module
 * - DB stage format: lowercase with underscores (e.g., 'germination', 'grand_growth')
 * - Stage category / adjacency / compatibility come ONLY from
 *   crop_stage_master + crop_stage_graph (cultivation_method aware)
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { stageFamily, stagesEquivalent } from '../runtime/stage-family-shim.ts';

export const STAGE_NORMALIZER_VERSION = '2.0.0';

// STAGE CATEGORY DEFINITIONS

export type StageCategory = 'SEEDLING' | 'VEGETATIVE' | 'REPRODUCTIVE' | 'MATURITY' | 'UNKNOWN';

// NOTE (2026-07-27): the hardcoded SEEDLING/PRE_SOWING/VEGETATIVE/REPRODUCTIVE/

// STAGE TO DB FORMAT MAPPING

const STAGE_DB_MAP: Record<string, string> = {
  // Seedling / germination variants (true germination window only)
  'seedling': 'germination',
  'sprouting': 'germination',
  'emergence': 'germination',
  'germination': 'germination',
  'establishment': 'germination',
  'early_growth': 'germination',

  // Pre-establishment (self-mapping — do NOT collapse into germination)
  'pre_sowing': 'pre_sowing',
  'sowing': 'sowing',
  'planting': 'planting',
  'post_planting': 'post_planting',

  // Transplanting (rice/tobacco/tomato) — post-germination, self-mapping.
  // Belongs to VEGETATIVE category per crop_stage_graph TRANSPLANTING→TILLERING.
  'transplanting': 'transplanting',

  // Vegetative variants
  'vegetative': 'tillering',
  'tillering': 'tillering',
  'early_tillering': 'tillering',
  'leaf_development': 'tillering',
  'stem_elongation': 'tillering',

  // Grand growth (sugarcane specific)
  'grand_growth': 'grand_growth',
  'grandgrowth': 'grand_growth',
  'grand-growth': 'grand_growth',
  'canopy': 'grand_growth',
  'cane_formation': 'grand_growth',

  // Reproductive variants
  'flowering': 'flowering',
  'reproductive': 'flowering',
  'fruiting': 'fruiting',
  'grain_filling': 'grain_filling',
  'pod_formation': 'pod_formation',
  'boll_formation': 'boll_formation',
  'boll_development': 'boll_formation',
  'boll_opening': 'boll_opening',
  'heading': 'heading',
  'booting': 'booting',
  'squaring': 'squaring',

  // Maturity variants
  'maturation': 'maturity',
  'maturity': 'maturity',
  'ripening': 'maturity',
  'pre_harvest': 'maturity',
  'harvesting': 'harvest',
  'harvest': 'harvest',
  'drying': 'harvest',
  'post_harvest': 'post_harvest',

  // Ratoon (sugarcane specific)
  'ratoon': 'ratoon',
  'ratoon_init': 'ratoon',
  'early_ratoon': 'ratoon',
  'post_irrigation': 'tillering',
};

// MAIN FUNCTIONS

// Normalize a stage name to database-compatible format.
// With a crop: the crop's own stage chain decides (crop_stage_master); STAGE_DB_MAP only when the crop has no
// row of that name (or the stage cache is not loaded).
export function normalizeStageForDB(
  stage: string | undefined | null,
  crop?: string | null,
  cultivationMethod?: string | null,
): string {
  if (!stage) return 'unknown';

  // Convert to lowercase and replace spaces/hyphens with underscores
  const key = stage.toLowerCase().trim().replace(/[\s-]+/g, '_');

  if (crop) {
    try {
      // deno-lint-ignore no-explicit-any
      const cache = (globalThis as any).__stageKnowledgeCacheRef;
      if (cache && typeof cache.resolveCropStageName === 'function') {
        const own = cache.resolveCropStageName(String(crop).toLowerCase(), key, cultivationMethod ?? null);
        if (own) return own;
      }
    } catch { /* fall through to the map */ }
  }

  // Look up in mapping
  return STAGE_DB_MAP[key] || key;
}

// DB-only stage category resolution (SSOT: crop_stage_master, scoped to the
export function getStageCategory(
  stage: string | undefined | null,
  crop?: string | null,
): StageCategory {
  if (!stage || !crop) return 'UNKNOWN';
  try {
    // deno-lint-ignore no-explicit-any
    const cache = (globalThis as any).__stageKnowledgeCacheRef;
    if (cache && typeof cache.getStageCategoryFromDB === 'function') {
      const cat = cache.getStageCategoryFromDB(crop, stage);
      if (cat) {
        console.log(`[STAGE_SSOT] source=crop_stage_master result=HIT crop=${crop} stage=${stage} category=${cat}`);
        return cat as StageCategory;
      }
    }
  } catch { /* fall through */ }
  console.log(`[STAGE_SSOT] source=crop_stage_master result=MISS crop=${crop ?? 'null'} stage=${stage} category=UNKNOWN`);
  return 'UNKNOWN';
}

// Get all stage variants for a DB query against `stage_applicable`.
export function getStageQueryVariants(
  stage: string | undefined | null,
  crop?: string | null,
): string[] {
  if (!stage) return ['all', '*'];

  const dbStage = normalizeStageForDB(stage, crop);
  const variants = new Set<string>([
    dbStage,
    dbStage.toLowerCase(),
    dbStage.toUpperCase(),
    'all',
    '*',
  ]);

  for (const s of stageFamily(dbStage, crop ?? null)) {
    variants.add(s);
    variants.add(s.toUpperCase());
  }

  return Array.from(variants);
}

// Check if two stages are compatible. Wildcards always pass; otherwise the DB
export function areStagesCompatible(
  ruleStage: string | undefined | null,
  currentStage: string | undefined | null,
  crop?: string | null,
  cultivationMethod?: string | null,
): boolean {
  if (!ruleStage || ruleStage === '*' || ruleStage.toLowerCase() === 'all') return true;
  if (!currentStage) return false;

  const a = normalizeStageForDB(ruleStage, crop, cultivationMethod);
  const b = normalizeStageForDB(currentStage, crop, cultivationMethod);
  if (a === b) return true;
  return stagesEquivalent(a, b, crop ?? null, cultivationMethod);
}

// Stage relevance score (0-1) for rule ranking.
export function calculateStageRelevanceScore(
  stageApplicable: string[] | null | undefined,
  currentStage: string,
  crop?: string | null,
  cultivationMethod?: string | null,
): number {
  if (!stageApplicable || !Array.isArray(stageApplicable) || stageApplicable.length === 0) {
    return 0.5; // Universal rules get base score
  }

  const current = normalizeStageForDB(currentStage, crop, cultivationMethod).toLowerCase();

  if (stageApplicable.some((s) => normalizeStageForDB(s, crop, cultivationMethod).toLowerCase() === current)) {
    return 1.0;
  }

  if (
    stageApplicable.some((s) =>
      stagesEquivalent(normalizeStageForDB(s, crop, cultivationMethod).toLowerCase(), current, crop ?? null, cultivationMethod)
    )
  ) {
    return 0.8;
  }


  if (stageApplicable.some((s) => {
    const lower = String(s || '').toLowerCase();
    return lower === '*' || lower === 'all';
  })) {
    return 0.5;
  }

  return 0.1;
}
