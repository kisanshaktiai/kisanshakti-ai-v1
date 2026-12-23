/**
 * Working steps of one chat question.
 *
 * While the decision brain works on a question it can tell the app which step it is on
 * ("reading the field", "checking the weather" …). The app opens one live channel when the chat
 * screen opens, named after an id the app makes itself, and sends that id with every question.
 * The server broadcasts `step` events on that channel:
 *
 *   { key: 'weather', state: 'start' }
 *   { key: 'weather', state: 'done', detail: '32° · no rain for 7 days' }
 *
 * `key` picks the words from the language files (chat.working.doing.<key> / chat.working.done.<key>);
 * a key the app has no words for is not shown. `detail` is short text already in the farmer's language.
 * When the server sends nothing, the list stays empty and the chat shows its one thinking line as before.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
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
  // The server sends several messages at almost the same moment and they can arrive in any order.
  // Only a newly started step closes the one that was running; a finished step that arrives late
  // (for example the weather) must not close the step in hand.
  if (step.state === 'done') return [...list, step];
  return [...list.map((s) => (s.state === 'start' ? { ...s, state: 'done' as const } : s)), step];
}

export function useChatWorkingSteps() {
  const [steps, setSteps] = useState<WorkingStep[]>([]);
  const stepsRef = useRef<WorkingStep[]>([]);
  // True only between sending a question and getting its answer; a late message is not shown.
  const listeningRef = useRef(false);
  const idRef = useRef<string>('');
  if (!idRef.current) idRef.current = crypto.randomUUID();
  // The brain reads the field, crop, soil, satellite and weather again for every question, and reports
  // them again. The farmer has already seen those ticks in this chat, so on a follow-up (for example
  // after picking an observation) they are not shown a second time while he waits. They stay in the
  // list kept with the answer, because that answer really was based on them.
  const scopeRef = useRef<string>('');
  const shownBeforeRef = useRef<Set<string>>(new Set());
  const readNowRef = useRef<Set<string>>(new Set());
  const visible = (list: WorkingStep[]) => list.filter((st) => !shownBeforeRef.current.has(st.key));

  // One channel for the whole visit to the chat screen, opened when the screen opens. Joining can take
  // a few seconds (in the Lovable preview the session is read through the editor first), and the
  // server's first steps arrive within about three seconds of a question, so a channel opened only at
  // send time can miss them.
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(`chat-steps:${idRef.current}`)
        .on('broadcast', { event: 'step' }, ({ payload }) => {
          if (!listeningRef.current) return;
          const before = stepsRef.current;
          stepsRef.current = mergeWorkingStep(before, payload);
          // A step the server itself reports as finished is something the brain read. (A phase such as
          // "understanding" is only ever reported as started, so it is shown on every question.)
          const p = payload as { key?: unknown; state?: unknown } | null;
          if (stepsRef.current !== before && p && p.state === 'done' && typeof p.key === 'string') {
            readNowRef.current.add(p.key);
          }
          setSteps(visible(stepsRef.current));
        })
        .subscribe();
    } catch (err) {
      // The steps are an extra; the chat must work even when the live channel cannot open.
      console.warn('[chat-steps] live channel not opened', err);
    }
    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  /**
   * Starts a new question and returns the channel id to send with it.
   * `scope` names what the question is about (the land tab); a new scope shows every step afresh.
   */
  const begin = useCallback((scope = ''): string => {
    if (scope !== scopeRef.current) {
      scopeRef.current = scope;
      shownBeforeRef.current = new Set();
    }
    readNowRef.current = new Set();
    stepsRef.current = [];
    setSteps([]);
    listeningRef.current = true;
    return idRef.current;
  }, []);

  /** Ends the question and returns the steps seen, all marked done. */
  const end = useCallback((): WorkingStep[] => {
    listeningRef.current = false;
    const seen = stepsRef.current.map((s) => ({ ...s, state: 'done' as const }));
    readNowRef.current.forEach((key) => shownBeforeRef.current.add(key));
    readNowRef.current = new Set();
    stepsRef.current = [];
    setSteps([]);
    return seen;
  }, []);

  return { steps, begin, end };
}

/** The steps the language files have words for, in the order they came. */
export function useShownWorkingSteps(steps?: WorkingStep[]) {
  const { t, i18n } = useTranslation();
  const shown = (steps ?? []).filter((s) => i18n.exists(`chat.working.done.${s.key}`) && i18n.exists(`chat.working.doing.${s.key}`));
  return { t, shown };
}
