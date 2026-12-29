# Archived comments - `supabase/functions/_shared/farmerAddressing.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 222, above: `export function getFarmerAddressing(p: {`

```text
// Build the addressing payload + LLM directive.
// Rewritten 2026-09-04: the directive is now driven by the farmer's REGION and
// LANGUAGE, and asks the model to use the customary respectful rural form of
// address of that region itself. Reason: when the state was unknown the old
// directive handed the model the English fallback "farmer friend", which it then
// transliterated into the farmer's script ("फार्मर फ्रेंड") — the exact failure
// the no-transliteration rule exists to prevent. The honorific table is kept as
// a SUGGESTION only when the farmer's own state matched it; a language-level
// fallback is never presented as the farmer's word.
```
