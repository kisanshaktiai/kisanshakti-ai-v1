# Archived comments - `supabase/functions/_shared/tenantAccessGuard.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 123, above: `let verifiedFarmerId: string | null = null;`

```text
  // 2026-09-21 (F-SEC-1): an anon-key request is only trusted through its
  // x-session-token, verified by the database exactly as RLS verifies it. The
  // x-farmer-id / x-tenant-id headers are checked for AGREEMENT with the
  // verified session below; they never establish identity on their own.
```
