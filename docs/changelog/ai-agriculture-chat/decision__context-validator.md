# Archived comments - `supabase/functions/ai-agriculture-chat/decision/context-validator.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 252, above: `const ndviValue = this.normalizeNDVIValue(input);`

```text
    // FIX: Normalize NDVI into single canonical value before validation
    // Priority: latest_value (AuthoritativeLandState) > current_ndvi (legacy) > facts.ndvi
```
