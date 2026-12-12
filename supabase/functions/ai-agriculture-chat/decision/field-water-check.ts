/**
 * ═══════════════════════════════════════════════════════════════════════════
 * FIELD WATER CHECK — what this land's own records say about its water
 * ───────────────────────────────────────────────────────────────────────────
 * CHANGE LOG (newest first)
 *   2026-12-07 — Created. A water question (its intent has an active `irrigation`
 *     row in direct_intent_rule_scope) was answered from the crop schedule alone:
 *     the land's water records were loaded (authoritative-state-loader
 *     weather.derived) but no code read them. This module reads them and returns
 *     English text blocks for the reply:
 *       • land_weather_state (weather pipeline, SOIL_WATER_BALANCE_FAO56@1.0):
 *         rain of the last 7 days and irrigation_needed — the pipeline's single
 *         irrigation authority (root-zone depletion vs RAW).
 *       • proactive_alerts, live IRRIGATION alerts of this land: the evaluator's
 *         decision with its satellite check (SAT_WATER_CORROBORATION@1.0) and the
 *         farmer wording stored on the alert.
 *       • crop_lifecycle_events IRRIGATION_APPLIED: the last watering recorded.
 *       • land_farm_state.canopy.vs_expected: whether the satellite picture of
 *         that date sits inside the stage's expected NDVI band
 *         (crop_stage_master). Outside the band the picture is not the crop.
 *         A two-picture verdict whose earlier picture predates sowing /
 *         transplanting (crop_schedules) is not about the crop either.
 *     Nothing is computed here: every verdict is a stored value. Numbers in the
 *     text are only farmer-visible ones (rain mm, dates). Root-zone depletion,
 *     TAW, RAW, ETc and SWSI are env_property_master.farmer_visible = false and
 *     never enter the text.
 *     English-only text — the caller translates each block with the whole-token
 *     number check; alert wording already stored in the farmer's language is
 *     passed through as is.
 * ═══════════════════════════════════════════════════════════════════════════
 */

export interface WaterBlock {
  text: string;
  /** true when the text is already in the farmer's language (stored alert wording). */
  localized: boolean;
}

export interface FieldWaterCheck {
  /** One heading sentence (also the advisor-card note title). */
  header: string;
  blocks: WaterBlock[];
  /** English copy of every block, for logs and audits. */
  english: string[];
}

export interface FieldWaterQuery {
  landId: string;
  intentCode: string;
  language: string;
  cropLabel?: string | null;
  traceId?: string | null;
}

const LIVE_ALERT_STATUSES = ['PENDING', 'DELIVERED', 'SEEN'];

/** Only alerts carrying an affirmative water-state verification may supply an instruction. */
export function isVerifiedWaterAlert(alert: unknown): boolean {
  const trigger = (alert as any)?.trigger_data;
  const verified = trigger?.derived?.water_state_verified ?? trigger?.water_state_verified;
  return verified === true;
}

/** A selected clarification option is a new decision event, not a continuation of the prior water query. */
export function shouldAttachFieldWaterCheck(
  intentCode: string | null | undefined,
  optionSelected: boolean,
): boolean {
  return !optionSelected && typeof intentCode === 'string' && intentCode.trim().length > 0;
}
const RAIN_WINDOW_DAYS = 7;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// "2026-12-04" → "4 Dec". Day and month name only, so a translation keeps every number.
function dayLabel(iso: unknown): string | null {
  const s = String(iso ?? '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month}` : null;
}

function daysBetween(a: string, b: string): number | null {
  const ms = new Date(a.slice(0, 10)).getTime() - new Date(b.slice(0, 10)).getTime();
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : null;
}

/** True when the intent's direct-lane scope contains the irrigation category. */
async function isWaterIntent(supabase: any, intentCode: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('direct_intent_rule_scope')
    .select('rule_category')
    .eq('intent_code', String(intentCode).trim().toUpperCase())
    .eq('rule_category', 'irrigation')
    .eq('is_active', true)
    .limit(1);
  if (error) throw new Error(`direct_intent_rule_scope: ${error.message}`);
  return Array.isArray(data) && data.length > 0;
}

export async function loadFieldWaterCheck(
  supabase: any,
  q: FieldWaterQuery,
): Promise<FieldWaterCheck | null> {
  if (!q.landId || !q.intentCode) return null;
  if (!(await isWaterIntent(supabase, q.intentCode))) return null;

  const lang = String(q.language || 'en').toLowerCase();
  const nowIso = new Date().toISOString();
  const [lwsRes, alertRes, irrRes, schedRes, farmRes] = await Promise.all([
    supabase.from('land_weather_state')
      .select('metric_date, rain_24h_mm, irrigation_needed')
      .eq('land_id', q.landId)
      .order('metric_date', { ascending: false })
      .limit(RAIN_WINDOW_DAYS + 1), // + today's row, which may not be finished yet
    supabase.from('proactive_alerts')
      .select('rule_id, title_en, title_mr, title_hi, message_en, message_mr, message_hi, trigger_data, created_at')
      .eq('land_id', q.landId)
      .eq('alert_category', 'IRRIGATION')
      .in('status', LIVE_ALERT_STATUSES)
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase.from('crop_lifecycle_events')
      .select('payload, created_at')
      .eq('land_id', q.landId)
      .eq('event_type', 'IRRIGATION_APPLIED')
      .order('created_at', { ascending: false })
      .limit(1),
    supabase.from('crop_schedules')
      .select('sowing_date, transplant_date')
      .eq('land_id', q.landId)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1),
    supabase.from('land_farm_state')
      .select('state_date, canopy')
      .eq('land_id', q.landId)
      .order('state_date', { ascending: false })
      .limit(1),
  ]);

  const lws = ((lwsRes as any)?.data ?? []) as Array<Record<string, unknown>>;
  const alertsRaw = ((alertRes as any)?.data ?? []) as Array<Record<string, any>>;
  const lastIrr = (((irrRes as any)?.data ?? []) as Array<Record<string, any>>)[0] ?? null;
  const sched = (((schedRes as any)?.data ?? []) as Array<Record<string, any>>)[0] ?? null;
  const farm = (((farmRes as any)?.data ?? []) as Array<Record<string, any>>)[0] ?? null;

  // One live alert per rule, newest first.
  const seen = new Set<string>();
  const unverifiedAlertCount = alertsRaw.filter((a) => !isVerifiedWaterAlert(a)).length;
  const alerts = alertsRaw.filter(isVerifiedWaterAlert).filter((a) => {
    const k = String(a.rule_id ?? '');
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (unverifiedAlertCount > 0) {
    console.warn(
      `[FIELD_WATER_ALERT_REJECTED] trace=${q.traceId ?? 'n/a'} ` +
      `unverified=${unverifiedAlertCount} accepted=${alerts.length}`,
    );
  }

  const blocks: WaterBlock[] = [];
  const english: string[] = [];
  const add = (text: string, localized = false, en?: string) => {
    blocks.push({ text, localized });
    english.push(en ?? text);
  };

  // ── 1. Rain and the watering record ─────────────────────────────────────
  // The day's row is complete once its rain is known; a newer row with rain still empty is a day
  // the weather pipeline has not finished, so the rain window and the estimate both use the
  // newest completed row (its date is printed in every sentence that uses it).
  const newest = lws.find((r) => num(r.rain_24h_mm) !== null) ?? null;
  const asOf = newest ? String(newest.metric_date ?? '') : '';
  const factLines: string[] = [];
  if (asOf) {
    const inWindow = lws.filter((r) => {
      const d = daysBetween(asOf, String(r.metric_date ?? ''));
      return d !== null && d >= 0 && d < RAIN_WINDOW_DAYS && num(r.rain_24h_mm) !== null;
    });
    if (inWindow.length > 0) {
      const sum = Math.round(inWindow.reduce((s, r) => s + (num(r.rain_24h_mm) as number), 0) * 10) / 10;
      const upTo = dayLabel(asOf);
      factLines.push(sum > 0
        ? `Rain on this field in the ${inWindow.length} days up to ${upTo}: ${sum} mm.`
        : `No rain was recorded on this field in the ${inWindow.length} days up to ${upTo}.`);
    }
  }

  const cropStart = String(sched?.transplant_date ?? sched?.sowing_date ?? '');
  const startWord = sched?.transplant_date ? 'transplanting' : 'sowing';
  const irrDate = lastIrr
    ? String((lastIrr.payload as any)?.observed_date ?? lastIrr.created_at ?? '').slice(0, 10)
    : '';
  const irrSinceStart = !!irrDate && (!cropStart || irrDate >= cropStart.slice(0, 10));
  if (irrSinceStart) {
    factLines.push(`The last watering recorded in the app for this field was on ${dayLabel(irrDate)}.`);
  } else {
    factLines.push(
      (cropStart && dayLabel(cropStart)
        ? `No watering is recorded in the app for this field since ${startWord} on ${dayLabel(cropStart)}.`
        : 'No watering is recorded in the app for this field.') +
      ' The soil-water estimate counts only recorded watering, so if you have watered, the field is wetter than the estimate.',
    );
  }
  add(factLines.join('\n'));

  // ── 2. Verdict: the live alert's own wording, else the estimate's stored value ──
  const pick = (a: Record<string, any>, field: 'message' | 'title'): { text: string; localized: boolean; en: string } | null => {
    const en = String(a[`${field}_en`] ?? '').trim();
    const own = lang !== 'en' ? String(a[`${field}_${lang}`] ?? '').trim() : '';
    if (own) return { text: own, localized: true, en: en || own };
    return en ? { text: en, localized: lang === 'en', en } : null;
  };
  if (alerts.length > 0) {
    for (const a of alerts) {
      const m = pick(a, 'message');
      if (m) add(m.text, m.localized, m.en);
    }
  } else {
    const need = newest ? newest.irrigation_needed : null;
    const on = dayLabel(asOf);
    if (need === true && on) add(`The soil-water estimate of ${on} says the soil in this field is drying.`);
    else if (need === false && on) add(`The soil-water estimate of ${on} does not call for watering.`);
    else add('There is no soil-water estimate for this field, so the records cannot say whether it needs water. Feel the soil near the roots before you give water.');
  }

  // ── 3. Satellite: the evaluator's verdict, only for a picture that matches the crop ──
  const satAlert = alerts.find((a) => a?.trigger_data?.satellite_water) ?? null;
  const sat = satAlert?.trigger_data?.satellite_water ?? null;
  const ev = satAlert?.trigger_data?.ndvi_evidence ?? null;
  const canopy = (farm?.canopy ?? null) as Record<string, any> | null;
  const picDate = String(ev?.date ?? '').slice(0, 10);
  const vsExpected = canopy && picDate && String(canopy.date ?? '').slice(0, 10) === picDate
    ? (canopy.vs_expected ?? null) : null;
  const crop = String(q.cropLabel ?? '').replace(/_/g, ' ').trim();
  let satBasis = 'none';
  if (sat) {
    satBasis = String(sat.basis ?? 'none');
    const pic = dayLabel(picDate);
    const prev = dayLabel(ev?.previous_date);
    const subject = vsExpected === 'within' ? 'the crop in this field' : 'the plants in this field';
    // A two-picture comparison whose earlier picture is from before sowing / transplanting compares
    // the field before the crop with the field after it, so it says nothing about the crop's water.
    const pairBasis = ['canopy_moisture_fell', 'canopy_moisture_rose', 'change_within_noise'].includes(satBasis);
    const prevIso = String(ev?.previous_date ?? '').slice(0, 10);
    const prevBeforeCrop = pairBasis && !!prevIso && !!cropStart && prevIso < cropStart.slice(0, 10);
    if (vsExpected === 'above' || vsExpected === 'below') {
      add(`The satellite picture of ${pic} does not match a ${crop || 'crop'} crop at this stage: it shows ` +
        `${vsExpected === 'above' ? 'more' : 'less'} green cover than expected. So the satellite cannot confirm this water check.`);
    } else if (prevBeforeCrop && prev) {
      add(`The earlier satellite picture of ${prev} is from before ${startWord}, so the satellite pictures ` +
        'cannot yet show how much water the crop holds.');
      satBasis = `${satBasis}:previous_before_crop_start`;
    } else if (satBasis === 'surface_water_visible') {
      const sw = dayLabel(sat.surface_water_date);
      add(`The satellite picture${sw ? ` of ${sw}` : ''} shows open water on this field.`);
    } else if (satBasis === 'canopy_moisture_fell' && pic && prev) {
      add(`The satellite pictures of ${prev} and ${pic} show ${subject} holding less water than before.`);
    } else if (satBasis === 'canopy_moisture_rose' && pic && prev) {
      add(`The satellite pictures of ${prev} and ${pic} show ${subject} holding more water than before.`);
    } else if (satBasis === 'canopy_moisture_held') {
      add(`The satellite pictures show ${subject} still holding as much water as in recent weeks.`);
    } else if (satBasis === 'change_within_noise' && pic && prev) {
      add(`The satellite pictures of ${prev} and ${pic} show no clear change in the water held by ${subject}.`);
    } else {
      add('No recent clear satellite picture is available to check the water of this field.');
    }
  } else {
    add('No satellite water check is available for this field today.');
  }

  console.log(
    `[FIELD_WATER_CHECK] trace=${q.traceId ?? 'n/a'} land=${q.landId.slice(0, 8)} intent=${q.intentCode} ` +
      `as_of=${asOf || 'none'} irrigation_needed=${newest ? String(newest.irrigation_needed) : 'none'} ` +
      `alerts=${alerts.map((a) => a.rule_id).join(',') || 'none'} watering=${irrSinceStart ? irrDate : 'none'} ` +
      `crop_start=${cropStart.slice(0, 10) || 'none'} sat=${satBasis} canopy=${vsExpected ?? 'unknown'} blocks=${blocks.length}`,
  );

  return {
    header: 'Water check for this field from its weather, satellite and watering records',
    blocks,
    english,
  };
}
