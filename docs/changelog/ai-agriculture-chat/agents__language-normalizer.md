# Archived comments - `supabase/functions/ai-agriculture-chat/agents/language-normalizer.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `export const LANGUAGE_NORMALIZER_VERSION = '2.0.0';`

```text
// STAGE 1: LANGUAGE NORMALIZER (deterministic, no LLM)
// Language is NOT detected here: it is supplied by the caller
// (options.language, the canonical SSOT). Script-range based detection
// lives in index.ts::detectLanguage.
```
