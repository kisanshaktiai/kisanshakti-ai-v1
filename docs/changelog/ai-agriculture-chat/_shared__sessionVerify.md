# Archived comments - `supabase/functions/_shared/sessionVerify.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 102, above: `export async function resolveVerifiedAccount(`

```text
/**
 * Resolve the caller as an account in one of the allowed roles. Service role is
 * trusted (cron/admin). Null when there is no live session, or the session's
 * active role is not in `allowedRoles`. Pass the roles the function serves, e.g.
 * ['SERVICE_PROVIDER'] — an empty list admits nobody.
 */
```

### Line 66, above: `export type AccountRole = 'FARMER' | 'SERVICE_PROVIDER' | 'CUSTOMER';`

```text
// ---------------------------------------------------------------------------
// Multi-role identity (2026-11-24, additive). Everything above is unchanged and
// still means "a farmer in the Farmer Workspace": after the identity cutover
// verified_session_context() returns no row for a session whose active role is
// Service Provider or Customer, so every function using resolveVerifiedCaller()
// stays closed to them without being edited.
//
// Provider and Customer functions (later tasks) use the two exports below. The
// role comes from the database on every call (public.verified_account_context),
// never from a header: a suspended or removed role stops resolving at once.
// ---------------------------------------------------------------------------
```

### Line 52, above: `export async function resolveVerifiedCaller(req: Request): Promise<VerifiedCaller | null> {`

```text
/**
 * Resolve the caller. Service role is trusted (cron/admin). Everything else
 * MUST present a session token the database verifies (hashed lookup, active,
 * unexpired — see public.verified_session_context). No header fallback.
 */
```

### Line 1, above: `import { createClient } from "npm:@supabase/supabase-js@2.57.2";`

```text
/**
 * sessionVerify — resolve WHO is calling an edge function, the same way RLS does.
 *
 * The farmer app holds no Supabase Auth session. It sends the public anon key
 * plus `x-session-token`, and the database resolves the farmer from that token
 * through `public.verified_session_context()` — the function every
 * farmer-scoped RLS policy already relies on via `get_current_farmer_id()`.
 *
 * `x-farmer-id` / `x-tenant-id` are NOT identity: anyone holding the public
 * anon key can set them. Until 2026-09-21 the shared guard and schedules-api
 * authorised on those two headers alone (checking only that the farmer row
 * belonged to the tenant — a public fact), so any anon-key holder could read
 * or edit any farmer's lands and schedules by UUID. This module closes that:
 * identity comes from the verified token; the headers may only agree with it.
 *
 * Mechanism copied from analytics-forecast/caller.ts (the one function that
 * already did this correctly) so there is a single way to verify a session.
 */
```
