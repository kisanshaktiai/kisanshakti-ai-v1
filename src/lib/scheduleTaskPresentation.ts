import { localizeDisplayUnits } from './localizeDisplayUnits';
export interface ScheduleTaskPresentation {
  what: string;
  how: string[];
  howMuch: string[];
  hasVerifiedAmount: boolean;
  technicalDetails: string[];
  needsTranslation: boolean;
}

const SOURCE_PREFIX = /^(?:source|evidence)\s*:/i;
const MACHINE_CONDITION_PREFIX = /^[a-z0-9_]+\s*:/i;
const INTERNAL_INSTRUCTION_PREFIX = /^(?:critical\s+soil\s+moisture)\s*:/i;
const ENGLISH_TECHNICAL_PREFIX = /^(?:temperature|humidity|conditions|instructions|precautions)\s*:/i;
const cleanText = (value: unknown): string | null => typeof value === 'string' && value.trim() && !['null', 'undefined'].includes(value.trim().toLowerCase()) ? value.trim() : null;
const asArray = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

function quantityText(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return cleanText(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const v = value as Record<string, unknown>;
    if (v.value !== null && v.value !== undefined) return `${String(v.value)}${cleanText(v.unit) ? ` ${cleanText(v.unit)}` : ''}`.trim();
  }
  return null;
}

function taskTypeLabelKey(taskType: string): string {
  const map: Record<string, string> = {
    irrigation: 'schedule.stages.irrigation', fertilizer: 'schedule.task_card.product_details', nutrition: 'schedule.task_card.product_details',
    pesticide: 'schedule.stages.pest_control', pest_management: 'schedule.stages.pest_control', disease_management: 'schedule.stages.pest_control',
    weed_management: 'schedule.stages.weeding', intercultural: 'schedule.stages.weeding', sowing: 'schedule.stages.sowing',
    seed_treatment: 'schedule.stages.sowing', land_preparation: 'schedule.stages.land_prep', monitoring: 'schedule.task_card.description',
    harvest: 'schedule.stages.harvest', post_harvest: 'schedule.stages.harvest'
  };
  return map[String(taskType || '').trim().toLowerCase()] || 'schedule.task_card.description';
}

function looksUntranslated(value: string, currentLanguage: string): boolean {
  if (currentLanguage === 'en' || !value) return false;
  const letters = value.match(/[A-Za-z]/g) || [];
  const nonAsciiLetters = value.match(/[^\x00-\x7F]/g) || [];
  return letters.length >= 4 && letters.length >= nonAsciiLetters.length * 2;
}

export function buildScheduleTaskPresentation(
  task: Record<string, unknown>,
  t: (key: string, fallback?: any) => string,
  currentLanguage?: string,
): ScheduleTaskPresentation {
  const resources = task.resources && typeof task.resources === 'object' && !Array.isArray(task.resources) ? task.resources as Record<string, unknown> : {};
  const effectiveLanguage = String(currentLanguage ?? resources.target_language ?? task.language ?? 'en').trim().toLowerCase().split('-')[0] || 'en';
  const taskType = String(task.task_type ?? '').trim().toLowerCase();
  const rawName = cleanText(task.task_name);
  const rawDescription = cleanText(task.task_description);
  const localizedName = cleanText(task.localized_task_name ?? resources.localized_task_name);
  const localizedDescription = cleanText(task.localized_task_description ?? resources.localized_task_description);
  const sourceLanguage = cleanText(task.language ?? resources.source_language);
  const nameUnsafe = effectiveLanguage !== 'en' && !localizedName && (sourceLanguage ? sourceLanguage.toLowerCase().split('-')[0] !== effectiveLanguage : looksUntranslated(rawName ?? '', effectiveLanguage));

  const what = effectiveLanguage === 'en'
    ? (rawName || t(taskTypeLabelKey(taskType)))
    : (localizedName || (!nameUnsafe ? rawName : null) || t(taskTypeLabelKey(taskType)));

  const technicalDetails = asArray(resources.technical_details).map(cleanText).filter((x): x is string => Boolean(x));
  const legacyTechnical: string[] = [];
  const instructions = asArray(task.instructions).map(cleanText).filter((x): x is string => Boolean(x)).filter((x) => {
    const technical = SOURCE_PREFIX.test(x) || MACHINE_CONDITION_PREFIX.test(x) || INTERNAL_INSTRUCTION_PREFIX.test(x) || ENGLISH_TECHNICAL_PREFIX.test(x);
    if (technical) legacyTechnical.push(x);
    return !technical;
  });
  const detailedSteps = asArray(task.detailed_steps).map(cleanText).filter((x): x is string => Boolean(x));
  const rawHow = [...detailedSteps, ...instructions];
  const descriptionUnsafe = effectiveLanguage !== 'en' && !localizedDescription && (sourceLanguage ? sourceLanguage.toLowerCase().split('-')[0] !== effectiveLanguage : looksUntranslated(rawDescription ?? '', effectiveLanguage));
  const localizedHow = localizedDescription && !descriptionUnsafe ? [localizedDescription] : [];
  // The main sentence of the card. It says what to do and the dose; the steps after it often hold only the amounts for the field.
  const mainSentence = !descriptionUnsafe ? rawDescription : null;

  // Existing schedules can contain English source text from before the hard language
  // invariant. Do not re-expose that text in a non-English farmer card.
  const safeRawHow = effectiveLanguage === 'en'
    ? rawHow
    : rawHow.filter((x) => !looksUntranslated(x, effectiveLanguage));
  const how: string[] = [];
  if (effectiveLanguage !== 'en' && localizedHow.length) how.push(...localizedHow);
  // Checked line by line: detailed_steps and instructions hold the same lines, so a line was shown twice.
  // 2026-12-30: the main sentence was shown only on a card without steps, so most cards lost it.
  for (const x of [...(mainSentence && !how.length ? [mainSentence] : []), ...safeRawHow]) if (!how.includes(x)) how.push(x);
  if (!how.length) {
    const fallbackDescription = effectiveLanguage === 'en'
      ? rawDescription
      : (localizedDescription || (!descriptionUnsafe ? rawDescription : null));
    if (fallbackDescription) how.push(fallbackDescription);
  }

  const howMuch: string[] = [];
  const seen = new Set<string>();
  const pushAmount = (labelKey: string, raw: unknown) => {
    const q = quantityText(raw); if (!q) return;
    const value = `${t(labelKey)}: ${q}`;
    if (!seen.has(value)) { seen.add(value); howMuch.push(value); }
  };
  if (taskType === 'irrigation') {
    // The generator stores the field water volume under resources.water_volume (depth × land area).
    // The dedicated column is not written by the atomic persist RPC, so read the computed value too
    // — otherwise a farmer sees a watering card with no quantity even though litres were computed.
    // Per-event is what he sets the pump to; the stage total is the fallback.
    const wv = (resources.water_volume ?? null) as { per_event_liters?: number | null; per_event_liters_min?: number | null; per_event_liters_max?: number | null; stage_total_liters?: number | null } | null;
    // 2026-12-28: the source prints a low and a high depth for one irrigation, so both are shown.
    const range = wv?.per_event_liters_min != null && wv?.per_event_liters_max != null
      ? `${wv.per_event_liters_min === wv.per_event_liters_max ? '' : `${wv.per_event_liters_min} - `}${wv.per_event_liters_max} litres` : null;
    pushAmount(
      'schedule.amount.water',
      range ?? task.water_required_liters ?? resources.water_required_liters ?? resources.water_liters ?? wv?.per_event_liters ?? wv?.stage_total_liters,
    );
  }
  else {
    pushAmount('schedule.amount.task_quantity', task.quantity ?? resources.quantity);
    pushAmount('schedule.amount.water', task.water_required_liters);
  }
  pushAmount('schedule.amount.fertilizer', resources.fertilizer_kg);
  pushAmount('schedule.amount.pesticide', resources.pesticide_ml);
  pushAmount('schedule.amount.fungicide', resources.fungicide_gm);
  pushAmount('schedule.amount.herbicide', resources.herbicide_ml);
  pushAmount('schedule.amount.bio_pesticide', resources.bio_pesticide_ml);
  pushAmount('schedule.amount.seed', resources.seed_quantity_kg);

  const needsTranslation = resources.needs_translation === true || nameUnsafe || descriptionUnsafe;
  // 2026-12-30: a card whose text is still to be written in the farmer's language is not left blank: the product as printed on
  // the bag and its amount for the field need no translation.
  if (needsTranslation && effectiveLanguage !== 'en') {
    for (const e of asArray(resources.product_equivalents)) {
      const v = e && typeof e === 'object' ? e as Record<string, unknown> : {};
      const name = cleanText(v.product_name), kg = Number(v.product_kg);
      const line = name && Number.isFinite(kg) && kg > 0 ? `${name}: ${kg} kg` : null;
      if (line && !seen.has(line)) { seen.add(line); howMuch.push(line); }
    }
  }

  const loc = (x: string) => localizeDisplayUnits(x, t, effectiveLanguage);
  return {
    what: loc(what), how: how.map(loc), howMuch: howMuch.map(loc), hasVerifiedAmount: howMuch.length > 0,
    technicalDetails: [...new Set([...technicalDetails, ...legacyTechnical])],
    needsTranslation,
  };
}