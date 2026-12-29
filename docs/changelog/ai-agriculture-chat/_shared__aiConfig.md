# Archived comments - `supabase/functions/_shared/aiConfig.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1038, above: `export type AITaskChainResult =`

```text
// ═══════════════════════════════════════════════════════════════════════════
// 2026-09-27 — REGISTRY LOOKUP + LEDGER FOR CALL SITES WITH THEIR OWN RETRY LOOPS
// ───────────────────────────────────────────────────────────────────────────
// ai-smart-schedule runs its own provider loops (per-chunk retries, Retry-After
// cooldowns, shared deadlines). Rewriting those loops onto callAITask would change
// behaviour the schedule relies on, so those sites only swap WHERE the model list
// comes from: resolveAITaskChain() returns the same registry chain callAITask uses
// (same cache, same route checks, same cold-start emergency default), and
// recordAITaskCall() writes the same ledger row callAITask writes.
// ═══════════════════════════════════════════════════════════════════════════
```

### Line 868, above: `async function orderChainByFreePool(`

```text
/**
 * 2026-10-04 — FREE TIER FIRST.
 * Reorders a route's chain so every step that can still be served from a key's complimentary pool is
 * tried before any step that would be billed. The sort has exactly two tiers and is stable, so it can
 * only move a free step ahead of a billed one: two free steps keep the admin's step_no order between
 * them, and so do two billed steps.
 * A step counts as free when its model belongs to a complimentary-token group (ai_model_group) AND at
 * least one enabled key of its provider has its secret set and still has room in that group
 * (used + reserve < pool) — the same test pickAIKey applies when it chooses the key.
 * The chain is returned UNCHANGED when the route has prefer_free_pool = false, when there is only one
 * step, when the pool-usage read is unavailable, or when every step sits in the same tier. An unknown
 * pool state therefore never changes which model answers.
 */
```

### Line 847, above: `let poolState: AIKeyPool = "paid";`

```text
  // 2026-10-04 — a failed pool-usage read used to return pool: "paid", which is indistinguishable in the
  // ledger from a deliberate paid call. It is now reported as "unknown" and warned about, so the one case
  // where the router cannot tell free from paid is visible on the API Keys screen.
```

### Line 817, above: `export async function pickAIKey(db: RegistryDb, model: AICatalogModel, opts: { exclude?: number[] } = {}): Pro`

```text
/**
 * The key to use for one call of `model`: the first enabled slot (slot_no order, `exclude`d and
 * cooling-down slots skipped) whose complimentary pool for the model's group still has room
 * (used + reserve < pool); when no slot has room, the lowest eligible slot, charged as "paid".
 * A model outside every group goes to the lowest eligible slot as "none". No ai_key_slot rows for the
 * provider ⇒ the legacy secret as slot 1 ("none"). Never throws.
 */
```

### Line 732, above: `export function aiModelGroupKey(snap: { groups: AIModelGroup[] } | null, model: Pick<AICatalogModel, "provider`

```text
// ── Key pool (2026-10-03) ─────────────────────────────────────────────────────────────────────

/** Complimentary-pool group of a model (ai_model_group, matched without the -YYYY-MM-DD snapshot suffix), or null. */
```

### Line 720, above: `function queueAILedger(db: RegistryDb, row: Record<string, unknown>): Promise<void> {`

```text
// 2026-10-02 — the ledger insert is taken off the request path: on the Supabase Edge Runtime the
// write is handed to EdgeRuntime.waitUntil (it completes after the response); anywhere else it is
// awaited as before. A chat turn makes up to five routed calls, so this removes up to five
// sequential inserts from the farmer's wait. writeAILedger never throws.
```

### Line 495, above: `jsonModeProviders?: AIProvider[];`

```text
  // ── 2026-09-27 — options that existing call sites already send, so they can move onto the
  // registry without changing their requests. None of them names a model.
  /** JSON mode for these providers only — reproduces buildAIRequest(useJsonMode), which set response_format json_object for gemini/lovable and never for openai. `jsonMode: true` (or route params.json_mode) applies to every provider and wins. */
```

### Line 342, above: `if (rejectsCustomTemperature(provider, model)) {`

```text
  // Temperature - Gemini works better with controlled temperature.
  // FIX (outage 2026-09-04, second 400 after the max_tokens fix): gpt-5.x / o-series
  // reject every non-default temperature ("Only the default (1) value is
  // supported"). For those models the key is simply not sent — the API then uses
  // its default. Every other provider/model keeps the existing behaviour exactly.
```

### Line 321, above: `if (options.maxTokens) {`

```text
  // Token limit handling.
  // FIX (outage 2026-09-04): newer OpenAI models (gpt-5.x and o-series reasoning
  // models) reject the legacy `max_tokens` and require `max_completion_tokens`
  // ("Unsupported parameter: 'max_tokens' is not supported with this model. Use
  // 'max_completion_tokens' instead."). Gemini's OpenAI-compatible endpoint still
  // uses `max_tokens`. Choose the key by provider + model so every buildAIRequest
  // caller is fixed centrally, with no caller-side changes.
```

### Line 228, above: `export function rejectsCustomTemperature(provider: AIProvider, model: string): boolean {`

```text
/** true when the provider+model pair rejects a caller-supplied temperature. */
// 2026-09-26 — Gemini 3 and later (direct Gemini API or via the Lovable gateway):
// Google "strongly recommend[s] keeping the temperature parameter at its default
// value of 1.0"; a lower value "may lead to unexpected behavior, such as looping or
// degraded performance" (ai.google.dev/gemini-api/docs/gemini-3). Same effect as the
// OpenAI rule: the key is not sent and the API uses its default. Gemini 2.x and
// earlier keep caller temperatures exactly as before.
```

### Line 210, above: `export function isNextGenOpenAIModel(model: string): boolean {`

```text
// Newer OpenAI models (gpt-5.x, and the o1/o3/o4 reasoning families) differ from
// the legacy Chat Completions contract in two ways, both verified live 2026-09-04:
//   1. they only accept `max_completion_tokens`; `max_tokens` returns HTTP 400;
//   2. they only accept the DEFAULT temperature (1); any other value returns
//      HTTP 400 ("'temperature' does not support 0.3 with this model").
// Legacy chat models (gpt-4o, gpt-4, gpt-3.5) keep `max_tokens` + free temperature.
// Matches on the model string so new model IDs in the same families need no code change.
// 2026-09-27 — gpt-6 and later belong to the same family (developers.openai.com model page
// for gpt-6-luna: max_completion_tokens, reasoning none…max). The old pattern stopped at
// gpt-5, so a gpt-6 name would have been sent max_tokens + a custom temperature. Only the
// legacy name-based paths use this; registry calls take the contract from ai_model_catalog.
```

### Line 18, above: `google: {`

```text
  // 2026-09-26 — Gemini 2.5 family replaced: Google limits 2.5 to prior users and its
  // retirement date is unsettled (Gemini API: none announced; Google Cloud lifecycle page:
  // 2026-10-20); Lovable marks 2.5 deprecated. Successors are the models Google
  // recommends for new work: 3.5 Flash-Lite (direct, same price as 2.5 Flash) and
  // 3.8 Flash (Lovable's default chat model). Gemini 3 models get no custom
  // temperature — see rejectsCustomTemperature().
```

### Line 1, above: `export type AIProvider = "openai" | "google" | "gemini" | "lovable";`

```text
// Centralized AI Configuration

// AI Provider types
// 2026-09-08 — "lovable" is the managed Lovable AI Gateway (LOVABLE_API_KEY). It is added as a
// narration provider because direct OpenAI/Gemini keys were returning sustained HTTP 429 during
// schedule narration, which left farmer schedules half-English.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 992, above: `if (route.prefer_free_pool && chain.length > 1) {`

```text
  // 2026-10-04 — free tier first, the same rule callAITask applies, so the call sites that run their own
  // retry loops (ai-smart-schedule) also try the complimentary-pool steps before the billed ones.
```

### Line 880, above: `const triedSlots: number[] = [];`

```text
    // 2026-10-03 — key pool: one model may be tried on several keys. A 429 on a key cools that key and
    // the same model goes straight to the next eligible key; any other failure moves to the next model.
```

### Line 850, above: `let routeStep1: string | null = null;`

```text
  // 2026-10-04 — free tier first: what the route's own step 1 was, and whether the chain was reordered.
  // Both go into the ledger row so the audit shows the admin's order next to the order actually tried.
```

### Line 520, above: `db.from("ai_key_slot").select("provider,slot_no,env_var,is_enabled,daily_pool,reserve_tokens").eq("is_enabled"`

```text
    // Key pool (2026-10-03). These two reads are TOLERANT: before migration 20261003100000 the tables do
    // not exist, and the router must keep working exactly as before (one key per provider).
```

### Line 497, above: `const aiKeyCooldownUntil = new Map<string, number>();`

```text
// 2026-10-03 — cooldown per KEY ("provider#slot"), not per provider: a 429 on one organisation's key
// says nothing about the other keys. Legacy single-key providers use slot 1.
```

### Line 489, above: `const AI_PROVIDER_QUOTA_COOLDOWN_MS = 5 * 60 * 1000;`

```text
// 2026-10-02 — exhausted credits ("insufficient_quota" / "no credits remaining") do not clear in seconds:
// cool the provider for 5 minutes so every call does not pay a failed round trip before its fallback.
```

### Line 475, above: `export type AIKeyPool = "free" | "paid" | "none" | "unknown";`

```text
/** Which pool a call was charged to: a key's complimentary pool, the organisation's paid balance, a provider with no pool at all, or (2026-10-04) a pool whose use could not be read. */
```

### Line 469, above: `minContentChars?: number;`

```text
  /** 2026-10-02 — an answer shorter than this many characters counts as empty_output and the chain moves
   *  on (ai-agriculture-chat forceTranslate kept its "longer than 30 characters" rule this way). */
```
