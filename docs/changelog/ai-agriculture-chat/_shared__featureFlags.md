# Archived comments - `supabase/functions/_shared/featureFlags.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.57.2';`

```text
/**
 * featureFlags.ts — deterministic reader for public.feature_flags.
 *
 * Verified live columns (2026-08-24): flag_name (UNIQUE), is_enabled bool,
 * rollout_percentage int4, target_tenants uuid[], target_users uuid[],
 * flag_status text, expires_at timestamptz.
 *
 * Semantics: enabled ⇔ is_enabled AND status active AND not expired AND
 *   ( farmer ∈ target_users OR tenant ∈ target_tenants OR bucket(farmer) < rollout_percentage ).
 * With rollout_percentage = 0 and empty targets the flag is OFF for everyone —
 * this is the current state of 'rag_general_chat' in the live DB.
 */
```
