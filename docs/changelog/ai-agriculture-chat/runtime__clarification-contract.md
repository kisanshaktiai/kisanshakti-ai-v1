# Archived change log — `supabase/functions/ai-agriculture-chat/runtime/clarification-contract.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-07-27 — Track A: removed `loadFallbackQuestions` +
 *   `clarification_fallback_questions` reads. Single farmer-label schema is
 *   observation_master × observation_translations.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `trace_id?: string | null;`:

```text
  // 2026-08-04 — lane/context threading so the applicability gate can enforce.
```

In-code note that stood above `console.error('[CLARIFICATION_CONTRACT] INFRA_FAILURE — fail-safe to option-less clarification:', e)`:

```text
    // FIX-B5b (P2, 2026-08-09): infrastructure failure, not "no candidates".
    // Returning [] is SAFE here — verified consumer behaviour: the orchestrator
    // refuses NLU fallback on empty candidates and emits an option-less
    // clarification (a question, never an answer). Log is marked INFRA_FAILURE
    // so audit can separate DB outages from legitimately-empty candidate sets.
```

In-code note that stood above `if (!allowedKeys || allowedKeys.size === 0) {`:

```text
  // PATCH 4 (BUG 4) — DB is the authority for admissibility. If the caller
  // FIX-B5a (P1, 2026-08-09): fail CLOSED. An empty allowlist means the DB
  // admissibility set could not be established; passing options through
  // unvalidated let un-vetted questions reach farmers. Returning [] routes the
  // turn to the orchestrator's existing safe option-less clarification path
  // (verified: it "refus[es] NLU fallback" and asks a generic observation
  // question). ROLLBACK: restore the passthrough filter.
```

In-code note that stood above ``:

```text
// ─── DB-driven fallback prompts — REMOVED 2026-07-27 ─────────────────────
```
