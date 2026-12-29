// Note: docs/changelog.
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
