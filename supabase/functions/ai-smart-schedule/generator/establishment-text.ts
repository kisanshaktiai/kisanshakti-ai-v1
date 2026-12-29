// 2026-11-13 — Day-0 establishment card wording — pure, database labels only.
//
// The first card of every schedule used to read "Sow the crop" / "Plan establishment using certified
// seed", so a farmer who had selected a named variety saw a card that could belong to any crop. The
// card now names the crop, the selected variety and the growth stage it belongs to. All three are
// database labels passed in; no crop, variety or stage word is typed here, and no quantity is added.
export interface EstablishmentFacts {
  cropLabel: string | null; cropCode: string | null; varietyName: string | null; stageLabel: string | null;
  seedKg: number | null; areaAcres: number | null;
  /** The plant count of the farmer's own layout, as one sentence; replaces the "quantity pending" words. */
  plantCountLine?: string | null;
  /** The crop regrows from the stubble of the crop before it (crop cycle "ratoon"): nothing is sown. */
  regrowsFromStubble?: boolean;
}
export function establishmentDescription(f: EstablishmentFacts): string {
  const subject = [f.cropLabel ?? f.cropCode, f.varietyName ? `(${f.varietyName})` : null].filter(Boolean).join(" ") || "the crop";
  // 2026-12-28: a ratoon card asked for "certified seed of this variety".
  if (f.regrowsFromStubble) return `${subject} regrows from the stubble, so no seed is needed. The days of this schedule count from the day the earlier crop was cut.`;
  const stage = f.stageLabel ? String(f.stageLabel) : null;
  if (f.seedKg == null && f.plantCountLine) return `Start ${subject}${stage ? ` at the ${stage} stage` : ""}. ${f.plantCountLine}`;
  return f.seedKg != null && f.areaAcres != null
    ? `Sow ${subject}${stage ? ` (${stage} stage)` : ""}. Use ${f.seedKg} kg of seed for ${f.areaAcres} acre.`
    : `Start ${subject}${stage ? ` at the ${stage} stage` : ""} using certified seed of this variety; the seed quantity is pending verification for this crop, variety and method.`;
}
