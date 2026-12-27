/**
 * CHANGE LOG (newest first)
 * 2026-12-27 UTC — STEP 0 SAFETY FIXES (docs/decision-brain/audit-v2/PLAN.md). Also builds the likely-cause reply (textBase); new loadCauseName.
 * 2026-12-27 UTC — buildNoCauseFoundReply: the honest reply when the farmer's signs lead to no cause the graph
 *   holds for this crop, stage and region and nothing more can be asked. Sentence from system_config
 *   no_cause_found_reply_<lang> (fallback _en), placeholders {signs} {crop}; sign wording from the database.
 * 2026-12-26 19:38 UTC — Archive: docs/changelog/ai-agriculture-chat/decision__confirmed-cause-reply.md
 */

import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';
import { getCropDisplayName } from '../utils/crop-names-cache.ts';

export interface ConfirmedCauseReplyInput {
  supabase: any;
  hypothesisId: string | null | undefined;
  cropCode: string | null | undefined;
  language: string | null | undefined;
  daysSinceSowing?: number | null;
  traceId?: string | null;
  /** system_config text to fill; default `confirmed_cause_no_advice`. `likely_cause_reply` names a cause that is not sure yet. */
  textBase?: 'confirmed_cause_no_advice' | 'likely_cause_reply';
  /** Tests only: replaces the system_config lookup. */
  templates?: Record<string, string>;
}

export interface ConfirmedCauseReply {
  text: string;
  lang_used: string;
  hypothesis_id: string;
  cause_name: string;
}

const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();

function readTemplate(input: ConfirmedCauseReplyInput, lang: string): string {
  const key = `${input.textBase ?? 'confirmed_cause_no_advice'}_${lang}`;
  const raw = input.templates ? input.templates[key] : getConfigRaw<string>(key, '');
  return typeof raw === 'string' ? raw.trim() : '';
}

/** Pure: fills the sentence. */
export function renderConfirmedCauseReply(
  template: string,
  values: { cause: string; crop: string; das: number | null | undefined },
): string {
  const das = typeof values.das === 'number' && Number.isFinite(values.das) ? String(values.das) : '-';
  return template
    .split('{cause}').join(values.cause)
    .split('{crop}').join(values.crop)
    .split('{das}').join(das)
    .trim();
}

/** The database name of a cause in the farmer's language (English as fallback); '' when it cannot be read. */
export async function loadCauseName(supabase: any, hypothesisId: unknown, language: unknown): Promise<string> {
  const id = String(hypothesisId ?? '').trim();
  if (!id || !supabase) return '';
  try {
    const { data } = await supabase.from('hypothesis_master').select('*').eq('hypothesis_id', id).maybeSingle();
    const row = (data ?? {}) as Record<string, unknown>;
    return String(row[`cause_name_${lower(language).split('-')[0] || 'en'}`] ?? '').trim() || String(row.cause_name_en ?? '').trim();
  } catch { return ''; }
}

/** Reads the data and builds the reply. Never throws: any gap returns null. */
export async function buildConfirmedCauseNoAdviceReply(
  input: ConfirmedCauseReplyInput,
): Promise<ConfirmedCauseReply | null> {
  const trace = input.traceId ?? 'n/a';
  try {
    const hypothesisId = String(input.hypothesisId ?? '').trim();
    if (!hypothesisId) return null;
    const lang = lower(input.language) || 'en';

    let langUsed = lang;
    let template = readTemplate(input, lang);
    if (!template && lang !== 'en') {
      template = readTemplate(input, 'en');
      langUsed = 'en';
    }
    if (!template) {
      console.warn(`[CONFIRMED_CAUSE_REPLY] trace=${trace} no ${input.textBase ?? 'confirmed_cause_no_advice'} text for lang=${lang} or en → not applied`);
      return null;
    }

    const { data, error } = await input.supabase
      .from('hypothesis_master')
      .select('*')
      .eq('hypothesis_id', hypothesisId)
      .maybeSingle();
    if (error) {
      console.warn(`[CONFIRMED_CAUSE_REPLY] trace=${trace} hypothesis_master error=${error.message} → not applied`);
      return null;
    }
    const row = (data ?? {}) as Record<string, unknown>;
    const causeName = String(row[`cause_name_${langUsed}`] ?? '').trim() || String(row.cause_name_en ?? '').trim();
    if (!causeName) {
      console.warn(`[CONFIRMED_CAUSE_REPLY] trace=${trace} hypothesis=${hypothesisId} has no cause name → not applied`);
      return null;
    }

    const cropCode = lower(input.cropCode);
    const crop = cropCode ? getCropDisplayName(cropCode, langUsed) : '';
    const text = renderConfirmedCauseReply(template, { cause: causeName, crop: crop || cropCode, das: input.daysSinceSowing });
    if (!text) return null;
    return { text, lang_used: langUsed, hypothesis_id: hypothesisId, cause_name: causeName };
  } catch (e) {
    console.warn(`[CONFIRMED_CAUSE_REPLY] trace=${trace} failed → not applied: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

export interface NoCauseFoundReply { text: string; lang_used: string }

/**
 * NO CAUSE FOUND reply. Never throws: no sentence in the database for the language or for English → null, and the
 * caller keeps its previous behaviour. No cause is named and no advice is given.
 */
export async function buildNoCauseFoundReply(input: {
  supabase: any; signLabels: ReadonlyArray<string>; cropCode: string | null | undefined;
  language: string | null | undefined; traceId?: string | null; templates?: Record<string, string>;
}): Promise<NoCauseFoundReply | null> {
  const trace = input.traceId ?? 'n/a';
  try {
    const lang = lower(input.language).split('-')[0] || 'en';
    const read = (l: string): string => {
      const key = `no_cause_found_reply_${l}`;
      const raw = input.templates ? input.templates[key] : getConfigRaw<string>(key, '');
      return typeof raw === 'string' ? raw.trim() : '';
    };
    let langUsed = lang;
    let template = read(lang);
    if (!template && lang !== 'en') { template = read('en'); langUsed = 'en'; }
    if (!template) {
      console.warn(`[NO_CAUSE_REPLY] trace=${trace} no no_cause_found_reply text for lang=${lang} or en → not applied`);
      return null;
    }
    const labels = Array.from(new Set((input.signLabels ?? []).map((x) => String(x ?? '').trim()).filter(Boolean)));
    if (labels.length === 0) return null;
    const cropCode = lower(input.cropCode);
    const crop = cropCode ? getCropDisplayName(cropCode, langUsed) : '';
    const text = template.split('{signs}').join(labels.join(', ')).split('{crop}').join(crop || cropCode).trim();
    return text ? { text, lang_used: langUsed } : null;
  } catch (e) {
    console.warn(`[NO_CAUSE_REPLY] trace=${trace} failed → not applied: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}
