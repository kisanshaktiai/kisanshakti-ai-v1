# Archived comments - `supabase/functions/_shared/rateLimiter.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 42, above: `const { data, error: hitError } = await supabase.rpc('rate_limit_hit', {`

```text
    // Count this request. The database does it under a lock for this
    // (identifier, endpoint) pair, so the limit also holds when many requests
    // arrive at the same moment (a read-then-write here let all of them pass).
```
