# Archived comments - `supabase/functions/ai-agriculture-chat/utils/working-steps.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `export type WorkingStepSender = (key: string, state: 'start' | 'done', detail?: string) => void;`

```text
/**
 * Working steps — tells the farmer app which step of the turn is running.
 *
 * The app makes one random id per question and sends it as `progressChannel`. Each call here
 * broadcasts one small message on the Realtime channel `chat-steps:<id>`; the app shows it while
 * the farmer waits. Contract: docs/living-farm/CHAT_WORKING_STEPS_CONTRACT.md.
 *
 * It is an extra: nothing is awaited, and a failed broadcast never reaches the turn.
 */
```
