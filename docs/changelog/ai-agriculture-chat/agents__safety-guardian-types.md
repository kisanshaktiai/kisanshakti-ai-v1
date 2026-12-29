# Archived comments - `supabase/functions/ai-agriculture-chat/agents/safety-guardian-types.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 183, above: `export const EMERGENCY_KEYWORDS = {`

```text
// Constants
// 2026-12-25 — the fixed list BANNED_SUBSTANCES_INDIA was removed: nothing read it; the banned check reads the
// chemical_regulatory_status table (utils/db-ssot/phase1-caches.ts).
// 2026-12-25 — the fixed product waiting-period table (PHI_DATABASE) was removed: the waiting period comes only from
// the fired rule (decision_rules.phi_days), which is label data for that crop.
```
