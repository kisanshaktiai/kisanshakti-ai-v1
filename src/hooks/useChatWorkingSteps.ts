/**
 * Working steps of one chat question.
 *
 * While the decision brain works on a question it can tell the app which step it is on
 * ("reading the field", "checking the weather" …). The app opens one live channel per
 * question, named after an id the app makes itself, and sends that id with the question.
 * The server broadcasts `step` events on that channel:
 *
 *   { key: 'weather', state: 'start' }
 *   { key: 'weather', state: 'done', detail: '32° · no rain for 7 days' }
 *
 * `key` picks the words from the language files (chat.working.doing.<key> / chat.working.done.<key>);
 * a key the app has no words for is not shown. `detail` is short text already in the farmer's language.
 * When the server sends nothing, the list stays empty and the chat shows its one thinking line as before.
 */
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';

export interface WorkingStep {
  key: string;
  state: 'start' | 'done';
  detail?: string;
}

const MAX_STEPS = 12;
const KEY_SHAPE = /^[a-z][a-z0-9_]{0,39}$/;

/** Keeps only well-formed steps; used for live events and for the list stored with an answer. */
export function cleanWorkingSteps(raw: unknown): WorkingStep[] {
  if (!Array.isArray(raw)) return [];
  const out: WorkingStep[] = [];
  for (const r of raw) {
    const s = cleanStep(r);
    if (s && !out.some((o) => o.key === s.key)) out.push(s);
    if (out.length >= MAX_STEPS) break;
  }
  return out;
}

function cleanStep(raw: unknown): WorkingStep | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.key !== 'string' || !KEY_SHAPE.test(r.key)) return null;
  const detail = typeof r.detail === 'string' ? r.detail.trim().slice(0, 80) : '';
  return { key: r.key, state: r.state === 'start' ? 'start' : 'done', ...(detail ? { detail } : {}) };
}

/** Adds a step, or updates the step with the same key. */
export function mergeWorkingStep(list: WorkingStep[], raw: unknown): WorkingStep[] {
  const step = cleanStep(raw);
  if (!step) return list;
  const at = list.findIndex((s) => s.key === step.key);
  if (at >= 0) {
    const next = list.slice();
    next[at] = { ...list[at], ...step };
    return next;
  }
  if (list.length >= MAX_STEPS) return list;
  // A new step means every earlier one has finished.
  return [...list.map((s) => (s.state === 'start' ? { ...s, state: 'done' as const } : s)), step];
}

export function useChatWorkingSteps() {
  const [steps, setSteps] = useState<WorkingStep[]>([]);
  const stepsRef = useRef<WorkingStep[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const close = useCallback(() => {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
  }, []);

  /** Opens the channel for a new question and returns the id to send with it. */
  const begin = useCallback((): string => {
    close();
    stepsRef.current = [];
    setSteps([]);
    const id = crypto.randomUUID();
    try {
      channelRef.current = supabase
        .channel(`chat-steps:${id}`)
        .on('broadcast', { event: 'step' }, ({ payload }) => {
          stepsRef.current = mergeWorkingStep(stepsRef.current, payload);
          setSteps(stepsRef.current);
        })
        .subscribe();
    } catch (err) {
      // The steps are an extra; the question must go out even when the live channel cannot open.
      console.warn('[chat-steps] live channel not opened', err);
    }
    return id;
  }, [close]);

  /** Closes the channel and returns the steps seen, all marked done. */
  const end = useCallback((): WorkingStep[] => {
    close();
    const seen = stepsRef.current.map((s) => ({ ...s, state: 'done' as const }));
    stepsRef.current = [];
    setSteps([]);
    return seen;
  }, [close]);

  return { steps, begin, end };
}

/** The steps the language files have words for, in the order they came. */
export function useShownWorkingSteps(steps?: WorkingStep[]) {
  const { t, i18n } = useTranslation();
  const shown = (steps ?? []).filter((s) => i18n.exists(`chat.working.done.${s.key}`) && i18n.exists(`chat.working.doing.${s.key}`));
  return { t, shown };
}
