# Archived comments - `supabase/functions/ai-agriculture-chat/decision/config-reply-text.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';`

```text
/**
 * CHANGE LOG (newest first)
 * 2026-12-27 UTC — New. Farmer sentences that live only in system_config, and the reply shape that shows them as text.
 *
 * Text rows: `<base>_<lang>` with `<base>_en` as fallback. No sentence is written in code: a missing row returns null
 * and logs an error, and the caller decides what happens then.
 */
```
