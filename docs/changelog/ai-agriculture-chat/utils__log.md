# Archived comments - `supabase/functions/ai-agriculture-chat/utils/log.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'trace';`

```text
// LOG LEVEL GATE — performance only, no behavioural effect.
// LOG_LEVEL env: error | warn | info | debug | trace  (default: info)
// Hot-path / per-item diagnostics should use logDebug/logTrace so production
// runs do not pay the string-building + I/O cost for thousands of lines.
```
