/**
 * ai-smart-schedule/water/taw.ts — root-zone available water for the schedule's irrigation cards.
 *
 * 2026-12-28 — SoilTextureInput, TawRawResult and computeTawRaw copied verbatim from
 * supabase/functions/weather/agricultural-calculations.ts. An Edge Function upload contains
 * only its own folder plus _shared, so the crop schedule cannot import a sibling function's
 * file. The formula is unchanged and the weather function stays the source of truth: change
 * it there and re-copy here.
 */
import { type MethodsMap, methodParam, methodTag } from "./sci-methods.ts";

export interface SoilTextureInput {
  /** Sand fraction 0..1 */
  sandFrac: number;
  /** Clay fraction 0..1 */
  clayFrac: number;
  /** Organic matter, % by weight */
  omPct?: number;
}

export interface TawRawResult {
  theta_fc: number;
  theta_wp: number;
  taw_mm: number;
  raw_mm: number;
  method: string;
}

/**
 * Total / readily available water for the root zone.
 * Methods: SAXTON_RAWLS_PTF@1.0 (Saxton & Rawls 2006, SSSAJ 70:1569–1578,
 * Eq.1 θ1500 and Eq.2 θ33) + SOIL_WATER_BALANCE_FAO56@1.0 (RAW = p·TAW).
 *
 * TAW = (θFC − θWP) · Zr · 1000  [mm]
 */
export function computeTawRaw(
  soilTexture: SoilTextureInput,
  rootDepthM: number,
  methods?: MethodsMap,
): TawRawResult {
  const S = Math.min(1, Math.max(0, soilTexture.sandFrac));
  const C = Math.min(1, Math.max(0, soilTexture.clayFrac));
  const OM = Math.max(0, soilTexture.omPct ?? 1.0);

  // Saxton & Rawls 2006 — permanent wilting point (1500 kPa)
  const t1500 = -0.024 * S + 0.487 * C + 0.006 * OM
    + 0.005 * (S * OM) - 0.013 * (C * OM) + 0.068 * (S * C) + 0.031;
  const thetaWp = t1500 + (0.14 * t1500 - 0.02);

  // Saxton & Rawls 2006 — field capacity (33 kPa)
  const t33 = -0.251 * S + 0.195 * C + 0.011 * OM
    + 0.006 * (S * OM) - 0.027 * (C * OM) + 0.452 * (S * C) + 0.299;
  const thetaFc = t33 + (1.283 * t33 * t33 - 0.374 * t33 - 0.015);

  const p = methodParam(methods, "SOIL_WATER_BALANCE_FAO56", "p_default", 0.5);
  const taw = Math.max(0, (thetaFc - thetaWp) * rootDepthM * 1000);

  return {
    theta_fc: thetaFc,
    theta_wp: thetaWp,
    taw_mm: taw,
    raw_mm: p * taw,
    method: `${methodTag(methods, "SAXTON_RAWLS_PTF")}+${methodTag(methods, "SOIL_WATER_BALANCE_FAO56")}`,
  };
}
