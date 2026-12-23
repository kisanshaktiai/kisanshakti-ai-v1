/**
 * Working steps — tells the farmer app which step of the turn is running.
 *
 * The app makes one random id per question and sends it as `progressChannel`. Each call here
 * broadcasts one small message on the Realtime channel `chat-steps:<id>`; the app shows it while
 * the farmer waits. Contract: docs/living-farm/CHAT_WORKING_STEPS_CONTRACT.md.
 *
 * It is an extra: nothing is awaited, and a failed broadcast never reaches the turn.
 */
export type WorkingStepSender = (key: string, state: 'start' | 'done', detail?: string) => void;

const ID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STEPS: WorkingStepSender = () => {};

export function createWorkingStepSender(progressChannel: unknown): WorkingStepSender {
  if (typeof progressChannel !== 'string' || !ID_SHAPE.test(progressChannel)) return NO_STEPS;
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return NO_STEPS;
  const topic = `chat-steps:${progressChannel}`;
  return (stepKey, state, detail) => {
    try {
      const payload: Record<string, string> = { key: stepKey, state };
      if (detail && state === 'done') payload.detail = String(detail).slice(0, 80);
      fetch(`${url}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
        body: JSON.stringify({ messages: [{ topic, event: 'step', payload }] }),
      }).then((r) => r.body?.cancel()).catch(() => {});
    } catch (_err) {
      // never let a progress message affect the answer
    }
  };
}
