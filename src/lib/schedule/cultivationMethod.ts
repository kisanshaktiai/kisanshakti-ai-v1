/** DB-derived crop establishment methods, never input/organic farming policies. */
export interface CropStageEvidence {
  cultivation_method: string | null;
  crop_cycle: string | null;
  stage_code: string | null;
  growth_stage: string | null;
  das_min?: number | null;
  das_max?: number | null;
  das_reference?: string | null;
}
export interface CropMethodMaster {
  method_code: string;
  method_name_en: string | null;
  method_name_hi: string | null;
  method_name_mr: string | null;
  requires_nursery: boolean | null;
  is_active: boolean;
  parent_method_code: string | null;
  /** what the crop's days are counted from: sowing, planting, transplanting, ratoon_initiation */
  field_clock_reference?: string | null;
  /** what is put in the ground: seed, sett, bud_chip, tuber, ratoon_stubble … */
  propagation_material?: string | null;
  /** establishment: how the crop is put in the field. management_system: a way of caring for it, on top of one of those. */
  method_class?: string | null;
}
export interface CropMethodLink { method_code: string; is_primary: boolean; }
export interface CultivationOption {
  code: string;
  nameEn: string;
  nameHi: string | null;
  nameMr: string | null;
  requiresNursery: boolean;
  primary: boolean;
  stageClockMethod: string | null;
  stageCount: number;
  hasCompleteCalendar: boolean;
  clockReference: string;
  material: string | null;
  /** usual days in the nursery: the end of the nursery stage that starts on the sowing day. Null when the table has none,
   *  and for a method that borrows its parent's calendar: its own seedling age can differ, so the parent's is not claimed. */
  nurseryDays: number | null;
  /** last day of this method's calendar */
  lastDay: number | null;
}
const TERMINAL = /(HARVEST|MATUR|RIPEN|CUTTING|PICKING)/i;
const norm = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();

const maxDay = (rows: CropStageEvidence[]): number | null => {
  const days = rows.map(s => s.das_max).filter((d): d is number => typeof d === 'number' && Number.isFinite(d) && d > 0);
  return days.length ? Math.max(...days) : null;
};

export function getCultivationOptions(
  master: CropMethodMaster[], links: CropMethodLink[],
  stages: CropStageEvidence[], selectedCycle: string | null
): CultivationOption[] {
  const cycle = norm(selectedCycle) || 'universal';
  const methods = new Map(master.filter(m => m.is_active).map(m => [norm(m.method_code), m]));
  return [...links].sort((a,b) => Number(b.is_primary)-Number(a.is_primary) ||
      a.method_code.localeCompare(b.method_code)).flatMap(link => {
    const method = methods.get(norm(link.method_code));
    if (!method) return [];
    let current: CropMethodMaster | undefined = method;
    let clock: string | null = null;
    const visited = new Set<string>();
    while (current && !visited.has(norm(current.method_code))) {
      visited.add(norm(current.method_code));
      const code = norm(current.method_code);
      const matching = stages.filter(s =>
        (norm(s.crop_cycle) === cycle || norm(s.crop_cycle) === 'universal') &&
        (!norm(s.cultivation_method) || norm(s.cultivation_method) === code));
      if (matching.length) { clock = current.method_code; break; }
      current = current.parent_method_code ? methods.get(norm(current.parent_method_code)) : undefined;
    }
    const scoped = clock ? stages.filter(s =>
      (norm(s.crop_cycle) === cycle || norm(s.crop_cycle) === 'universal') &&
      (!norm(s.cultivation_method) || norm(s.cultivation_method) === norm(clock))) : [];
    return [{
      code: method.method_code,
      nameEn: method.method_name_en || method.method_code,
      nameHi: method.method_name_hi,
      nameMr: method.method_name_mr,
      requiresNursery: method.requires_nursery === true,
      primary: link.is_primary === true,
      stageClockMethod: clock,
      stageCount: scoped.length,
      hasCompleteCalendar: scoped.some(s =>
        TERMINAL.test(s.stage_code || '') || TERMINAL.test(s.growth_stage || '')),
      clockReference: norm(method.field_clock_reference) || 'sowing',
      material: norm(method.propagation_material) || null,
      nurseryDays: method.requires_nursery === true && norm(clock) === norm(method.method_code) ? maxDay(scoped.filter(s =>
        norm(s.das_reference) === 'nursery_sowing' && s.das_min === 0)) : null,
      lastDay: maxDay(scoped),
    }];
  });
}

/** One way to grow this crop that has a full calendar: a method inside a crop cycle ('' when the crop has no cycles). */
export interface PlantingChoice extends CultivationOption { key: string; cycle: string; }

/**
 * Every way this crop can be started, in one list, so the farmer answers one question instead of "cycle" and then
 * "method". A method without a full calendar in a cycle is not offered in it. Only the tables decide; no crop is named.
 * A management system (cultivation_method_master.method_class) is not a way to plant, so it is not asked here.
 */
export function getPlantingChoices(master: CropMethodMaster[], links: CropMethodLink[], stages: CropStageEvidence[]): PlantingChoice[] {
  const cycles = [...new Set(stages.map(s => norm(s.crop_cycle)).filter(c => c && c !== 'universal'))].sort();
  const planting = master.filter(m => norm(m.method_class) !== 'management_system');
  return (cycles.length ? cycles : ['']).flatMap(cycle =>
    getCultivationOptions(planting, links, stages, cycle || null)
      .filter(o => o.hasCompleteCalendar)
      .map(o => ({ ...o, cycle, key: `${cycle}:${o.code}` })))
    .sort((a, b) => Number(b.primary) - Number(a.primary));
}

/** Up to three choices are asked as they are. More are asked in two steps: with seedlings, or seed in the field. */
export function groupPlantingChoices(choices: PlantingChoice[]): { nursery: PlantingChoice[]; direct: PlantingChoice[] } | null {
  if (choices.length <= 3) return null;
  const nursery = choices.filter(c => c.requiresNursery), direct = choices.filter(c => !c.requiresNursery);
  return nursery.length && direct.length ? { nursery, direct } : null;
}

/** Minimal shape of a variety_cultivation_agronomy row needed for method suitability. */
export interface MethodSuitabilityRow { id: string; cultivation_method: string; is_suitable: boolean; }
export type MethodSuitabilityState = 'recommended' | 'not_recommended' | 'unknown';

/**
 * Mirrors the schedule service gate: a method is unsuitable when any active DB row for the
 * method itself or its stage-clock parent says is_suitable=false. Crop/variety agnostic.
 */
export function methodSuitabilityFor<T extends MethodSuitabilityRow>(
  option: Pick<CultivationOption, 'code' | 'stageClockMethod'>, rows: T[]
): { state: MethodSuitabilityState; unsuitable: T[] } {
  const candidates = new Set([norm(option.code), norm(option.stageClockMethod)].filter(Boolean));
  const matching = rows.filter(r => candidates.has(norm(r.cultivation_method)));
  const unsuitable = matching.filter(r => r.is_suitable === false);
  if (unsuitable.length) return { state: 'not_recommended', unsuitable };
  if (matching.some(r => r.is_suitable === true && norm(r.cultivation_method) === norm(option.code)))
    return { state: 'recommended', unsuitable: [] };
  return { state: 'unknown', unsuitable: [] };
}
