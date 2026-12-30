/** The yield goal question of the schedule form. The goals and the dose come from the schedule service; nothing is worked out here. */
export interface YieldGoalOption { equation_id: string; target_t_ha: number; tonnes_per_acre: number }
export interface YieldGoalRequest { equationId: string; targetTHa: number; soilN: number; soilP: number; soilK: number }
export interface YieldGoalAnswer { goal: string | null; n: string; p: string; k: string }
export const NO_GOAL: YieldGoalAnswer = { goal: null, n: '', p: '', k: '' };

export const goalKey = (g: YieldGoalOption) => `${g.equation_id}|${g.target_t_ha}`;

/** Limits of a soil report in kg per hectare; a larger figure is in another unit. The service uses the same ones. */
export const SOIL_LIMIT = { n: 1000, p: 200, k: 2000 } as const;
export function parseSoil(text: string, max: number): number | null {
  const v = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(v) && v > 0 && v <= max ? v : null;
}

/** The saved answer of a draft, back in the form. */
export function answerOf(saved: unknown): YieldGoalAnswer {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<YieldGoalRequest>;
  return typeof s.equationId === 'string' && s.targetTHa
    ? { goal: goalKey({ equation_id: s.equationId, target_t_ha: s.targetTHa, tonnes_per_acre: 0 }), n: String(s.soilN ?? ''), p: String(s.soilP ?? ''), k: String(s.soilK ?? '') }
    : NO_GOAL;
}

/** What is sent: only a printed goal with all three soil figures. Anything less means the season's dose. */
export function goalRequest(a: YieldGoalAnswer, goals: YieldGoalOption[]): YieldGoalRequest | null {
  const g = goals.find((x) => goalKey(x) === a.goal);
  const n = parseSoil(a.n, SOIL_LIMIT.n), p = parseSoil(a.p, SOIL_LIMIT.p), k = parseSoil(a.k, SOIL_LIMIT.k);
  return g && n && p && k ? { equationId: g.equation_id, targetTHa: g.target_t_ha, soilN: n, soilP: p, soilK: k } : null;
}
