/**
 * PROVENANCE: verbatim copy of supabase/functions/weather/soil-texture-defaults.ts, made 2026-12-28.
 * An Edge Function upload contains only its own folder plus _shared, so the crop
 * schedule cannot import a sibling function's file. The weather function stays the
 * source of truth: change it there and re-copy here.
 */
/**
 * Representative sand/clay fractions per soil_type, used ONLY when soil_health
 * has no measured texture. Indicative NBSS&LUP / FAO textural class centroids.
 * TODO: move to sci_method_registry as SOIL_TEXTURE_CLASS_DEFAULTS@1.0.
 *
 * 2026-12-28: moved here unchanged from derive-pipeline.ts, so that the crop
 * schedule reads the same table as the daily water engine.
 */
export const SOIL_TEXTURE_DEFAULTS: Record<string, { sand: number; clay: number; om: number }> = {
  black: { sand: 0.20, clay: 0.50, om: 0.7 },
  black_cotton: { sand: 0.20, clay: 0.50, om: 0.7 },
  vertisol: { sand: 0.20, clay: 0.50, om: 0.7 },
  clay: { sand: 0.20, clay: 0.55, om: 0.8 },
  clayey: { sand: 0.20, clay: 0.55, om: 0.8 },
  red: { sand: 0.55, clay: 0.25, om: 0.5 },
  laterite: { sand: 0.55, clay: 0.25, om: 0.5 },
  alfisol: { sand: 0.55, clay: 0.25, om: 0.5 },
  sandy: { sand: 0.85, clay: 0.05, om: 0.3 },
  sandy_loam: { sand: 0.70, clay: 0.12, om: 0.5 },
  entisol: { sand: 0.80, clay: 0.08, om: 0.3 },
  alluvial: { sand: 0.45, clay: 0.22, om: 0.7 },
  loamy: { sand: 0.42, clay: 0.20, om: 0.9 },
  inceptisol: { sand: 0.45, clay: 0.22, om: 0.7 },
};
