// ai-smart-schedule/db/seed-rate-standard.ts — which crop-standard seed rate applies to a land (pure).
//
// 2026-12-24 — The crop standard was picked by crop + method + variety family only. So a rate
// written for one state served every state, and a crop sown late was given the rate written for
// timely sowing (and, of a range, its middle). A standard row may now say what it is written for:
// region_code, university_code, sowing_class (the classes of crop_sowing_window) and water_regime.
// A row that leaves one of these empty is written for every value of it.
//
// A row is usable only when nothing it states contradicts the land. Among usable rows the most
// specific wins, in this order: variety family, sowing class, water regime, region, university.
// Where the land's sowing class or water regime is not known, a row written for one particular
// class or regime is not used — the class is never guessed. Nothing here names a crop.

import { universityTier } from "./university-scope.ts";

const norm = (v: unknown): string => String(v ?? "").trim().toLowerCase();

export interface SeedRateStandardContext {
  family: string;
  /** Normalises a row's seed_rate_variety_type to the same family vocabulary as `family`. */
  familyOf: (rowVarietyType: unknown) => string;
  regionCode?: string | null;
  universityCode?: string | null;
  sowingClass?: string | null;
  waterRegime?: string | null;
}

export function selectSeedRateStandard<T extends Record<string, unknown>>(rows: T[], ctx: SeedRateStandardContext): T | null {
  const region = norm(ctx.regionCode), cls = norm(ctx.sowingClass), regime = norm(ctx.waterRegime);
  const scored: Array<{ row: T; score: number }> = [];
  for (const row of rows) {
    const rowFamily = row.seed_rate_variety_type == null ? "" : ctx.familyOf(row.seed_rate_variety_type);
    if (rowFamily && rowFamily !== ctx.family) continue;
    const rowRegion = norm(row.region_code);
    // A row of another state is never used; with the land's state unknown, behaviour is as before.
    if (rowRegion && region && rowRegion !== region) continue;
    const rowClass = norm(row.sowing_class);
    if (rowClass && rowClass !== cls) continue;
    const rowRegime = norm(row.water_regime);
    if (rowRegime && rowRegime !== "any" && rowRegime !== regime) continue;
    const tier = universityTier(row as { university_code?: string | null }, ctx.universityCode);
    scored.push({
      row,
      score: (rowFamily ? 16 : 0) + (rowClass ? 8 : 0) + (rowRegime && rowRegime !== "any" ? 4 : 0) + (rowRegion ? 2 : 0) + (tier === "own" ? 1 : tier === "shared" ? 0.5 : 0),
    });
  }
  scored.sort((a, b) => b.score - a.score || String(a.row.id ?? "").localeCompare(String(b.row.id ?? "")));
  return scored[0]?.row ?? null;
}
