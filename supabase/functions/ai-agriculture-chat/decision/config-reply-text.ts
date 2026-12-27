/**
 * CHANGE LOG (newest first)
 * 2026-12-27 UTC — New. Farmer sentences that live only in system_config, and the reply shape that shows them as text.
 *
 * Text rows: `<base>_<lang>` with `<base>_en` as fallback. No sentence is written in code: a missing row returns null
 * and logs an error, and the caller decides what happens then.
 */
import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';

export interface ConfigText { text: string; lang_used: string }

/** Never throws. */
export function readConfigText(base: string, language: string | null | undefined, traceId?: string | null): ConfigText | null {
  const lang = String(language ?? '').trim().toLowerCase().split('-')[0] || 'en';
  for (const l of lang === 'en' ? ['en'] : [lang, 'en']) {
    const raw = getConfigRaw<unknown>(`${base}_${l}`, '');
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (text) return { text, lang_used: l };
  }
  console.error(`[CONFIG_TEXT_MISSING] trace=${traceId ?? 'n/a'} system_config has no ${base}_${lang} and no ${base}_en`);
  return null;
}

/** A reply that is only a sentence: no product, no dose, no rule. */
export function buildPlainTextReply(a: {
  text: string; language: string; sessionId: string; farmerId?: string; traceId: string; source: string;
  agentsUsed: string[]; startTime: number; sessionStateUpdate?: Record<string, unknown>; safetyStatus?: string;
  lockedCropContext?: unknown;
}): any {
  const lang = String(a.language || 'en');
  const id = `${a.source.toLowerCase()}_${Date.now()}`;
  return {
    type: 'DECISION_PROVIDED',
    session_id: a.sessionId,
    ...(a.sessionStateUpdate ? { session_state_update: a.sessionStateUpdate } : {}),
    communication: {
      message_id: crypto.randomUUID(), decision_id: id, session_id: a.sessionId, farmer_id: a.farmerId ?? '',
      language: lang, format: 'RICH_TEXT', tone: 'FRIENDLY', created_at: new Date().toISOString(),
      main_message: { full_text: { [lang]: a.text, en: a.text } },
      quick_actions: [],
      metadata: { word_count: a.text.split(/\s+/).length, reading_time_seconds: 10, confidence_score: 0, source: a.source, response_type: 'INFORMATION' },
    },
    decision_output: {
      decision_id: id, session_id: a.sessionId, status: 'INFORMATION_PROVIDED', decision_brain_source: true,
      actions_returned: [], metadata: { source: a.source, trace_id: a.traceId },
    },
    metadata: {
      confidence: 0, safety_status: a.safetyStatus ?? 'SAFE', rules_applied: 0,
      processing_time_ms: Date.now() - a.startTime, agents_used: [...a.agentsUsed, a.source], trace_id: a.traceId,
      fixed_text_source: a.source,
      ...(a.lockedCropContext ? { lockedCropContext: a.lockedCropContext } : {}),
      ...(a.sessionStateUpdate ? { session_state_update: a.sessionStateUpdate } : {}),
    },
  };
}
