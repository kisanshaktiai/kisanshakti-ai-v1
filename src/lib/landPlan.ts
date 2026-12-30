/**
 * What a farmer wants to do with a land between two crops, and the work that
 * goes with it.
 *
 * A land has work from its crop schedule only while a crop stands. After the
 * harvest the schedule is closed and the land is free, but that is when it
 * needs the tractor most. So the farmer is asked one question (new crop, let
 * the same crop grow again, keep it empty, not decided) and the services
 * follow his answer, not a guess.
 *
 * The answer is kept on this phone only. No day counts and no crop names are
 * written here: the steps are kinds of work from the service catalogue, and
 * the farmer picks the ones he needs.
 */
export type PlanChoice = 'new_crop' | 'regrow' | 'rest' | 'undecided';

export interface LandPlan {
  choice: PlanChoice;
  /** The crop schedule that was running when he answered; null when the land was free. */
  scheduleId: string | null;
  /** About when he will sow or plant, "YYYY-MM-DD"; null while not said. */
  plantOn: string | null;
  /** Keys of the steps he marked as done. */
  done: string[];
  /** The day he answered, "YYYY-MM-DD". */
  savedOn: string;
}

export interface PlanStep {
  key: string;
  family: string;
  /** One service inside the family; absent when the whole family fits. */
  category?: string;
}

const RESIDUE: PlanStep = { key: 'residue', family: 'RESIDUE' };
const SOIL_TEST: PlanStep = { key: 'soil_test', family: 'CROP_PROTECTION', category: 'SOIL_TESTING' };
const MANURE: PlanStep = { key: 'manure', family: 'CROP_PROTECTION', category: 'FERTILISER_APPLICATION' };
const TILLAGE: PlanStep = { key: 'tillage', family: 'LAND_PREP' };

export const PLAN_STEPS: Record<PlanChoice, PlanStep[]> = {
  new_crop: [
    RESIDUE, SOIL_TEST, MANURE, TILLAGE,
    { key: 'plants', family: 'NURSERY' },
    { key: 'planting', family: 'SOWING_PLANTING' },
  ],
  regrow: [
    { key: 'stubble', family: 'RESIDUE', category: 'STUBBLE_SHAVER' },
    { key: 'trash', family: 'RESIDUE', category: 'RESIDUE_MULCHER' },
    { key: 'gaps', family: 'SOWING_PLANTING', category: 'MANUAL_TRANSPLANTING' },
    MANURE,
  ],
  rest: [RESIDUE, SOIL_TEST, TILLAGE],
  undecided: [RESIDUE, SOIL_TEST, TILLAGE],
};

/** An answer is about the gap between two crops; one older than this is asked again. */
const PLAN_KEEPS_DAYS = 180;
const DAY_MS = 86_400_000;
const CHOICES: readonly PlanChoice[] = ['new_crop', 'regrow', 'rest', 'undecided'];
const keyOf = (farmerId: string) => `ks_land_plans:${farmerId}`;

function readAll(farmerId: string): Record<string, LandPlan> {
  try {
    const value = JSON.parse(localStorage.getItem(keyOf(farmerId)) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/**
 * The answer that still holds for this land: the one given while the present
 * schedule was running or before the land got one. A new schedule ends it.
 */
export function readLandPlan(farmerId: string, landId: string, runningScheduleId: string | null, today: string): LandPlan | null {
  const plan = readAll(farmerId)[landId];
  if (!plan || !CHOICES.includes(plan.choice)) return null;
  if (runningScheduleId && plan.scheduleId !== runningScheduleId) return null;
  const age = (Date.parse(today) - Date.parse(plan.savedOn)) / DAY_MS;
  if (!(age >= 0 && age <= PLAN_KEEPS_DAYS)) return null;
  return { ...plan, plantOn: plan.plantOn ?? null, done: Array.isArray(plan.done) ? plan.done : [] };
}

export function saveLandPlan(farmerId: string, landId: string, plan: LandPlan | null): void {
  try {
    const all = readAll(farmerId);
    if (plan) all[landId] = plan; else delete all[landId];
    localStorage.setItem(keyOf(farmerId), JSON.stringify(all));
  } catch { /* storage may be closed; the answer then holds for this screen only */ }
}

/** The first step of the answer he has not marked as done. */
export function nextPlanStep(plan: LandPlan): PlanStep | null {
  return PLAN_STEPS[plan.choice].find((s) => !plan.done.includes(s.key)) ?? null;
}

// ── the next work of a standing crop ─────────────────────────────────────────

/** One row of task_type_service_map: which service helps with which kind of task. */
export interface TaskServiceRow { task_type: string; category_code: string; sort_order: number }
export interface ServiceTask { id: string; task_name: string | null; task_type: string | null; task_date: string; status: string | null }

/** Work whose day may be behind us and is still true while the crop stands: a crop not cut yet still has to be cut. */
const STILL_DUE = new Set(['harvest']);

/**
 * The next unfinished task that a service can help with: the earliest from
 * today on, else a harvest whose day has passed. A task that passed and was
 * never ticked is not shown as work to do, because it may well be done.
 */
export function nextServiceTask(tasks: ServiceTask[], rows: TaskServiceRow[], today: string): ServiceTask | null {
  const helped = new Set(rows.map((r) => r.task_type));
  const open = tasks
    .filter((t) => t.task_name && t.task_type && helped.has(t.task_type) && t.status !== 'completed' && t.status !== 'skipped' && t.status !== 'cancelled')
    .map((t) => ({ ...t, task_date: String(t.task_date).slice(0, 10) }))
    .sort((a, b) => a.task_date.localeCompare(b.task_date));
  return open.find((t) => t.task_date >= today)
    ?? open.find((t) => STILL_DUE.has(t.task_type as string))
    ?? null;
}

/** Whole days from today to a day; negative when it has passed. */
export function daysUntil(day: string, today: string): number {
  return Math.round((Date.parse(day) - Date.parse(today)) / DAY_MS);
}

/**
 * Where "call for help" leads for a kind of task: the first of its services
 * whose family has someone near, else simply the first.
 */
export function serviceForTask(
  taskType: string | null, rows: TaskServiceRow[],
  categories: readonly { code: string; parent_code: string | null }[], countOf: (family: string) => number,
): { family: string; category?: string } | null {
  const found = rows
    .filter((r) => r.task_type === taskType)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((r) => categories.find((c) => c.code === r.category_code))
    .filter((c): c is { code: string; parent_code: string | null } => !!c)
    .map((c) => (c.parent_code ? { family: c.parent_code, category: c.code } : { family: c.code }));
  return found.find((s) => countOf(s.family) > 0) ?? found[0] ?? null;
}
