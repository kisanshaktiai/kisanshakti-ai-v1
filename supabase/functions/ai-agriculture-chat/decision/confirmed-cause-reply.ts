/**
 * CHANGE LOG (newest first)
 * 2026-12-22 UTC — New. CONFIRMED CAUSE, NO ADVICE reply.
 *
 * When the farmer's own signs confirm a cause (unique winning hypothesis, no required sign missing) and no
 * rule linked to that cause applies at the field's stage, the brain says so: it names the cause and states
 * that it holds no verified advice for it at this stage. Before, the turn fell through to a card that asked
 * the farmer again what he sees (live 2026-12-22 trace_mxz0geof_u3aj7q).
 *
 * Everything is data:
 *   - the sentence        system_config  confirmed_cause_no_advice_<lang>  (fallback _en);
 *                         placeholders {cause} {crop} {das};
 *   - the cause's name    hypothesis_master.cause_name_<lang>  (fallback cause_name_en);
 *   - the crop's name     crops master via utils/crop-names-cache.
 * No sentence in the database for the language or for English, no cause name, or any error → null, and the
 * caller keeps its previous behaviour. Nothing is invented here and no advice is given.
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
  const key = `confirmed_cause_no_advice_${lang}`;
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
      console.warn(`[CONFIRMED_CAUSE_REPLY] trace=${trace} no confirmed_cause_no_advice text for lang=${lang} or en → not applied`);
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
