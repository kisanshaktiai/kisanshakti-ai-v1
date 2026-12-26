# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/db-ssot/ai-registry-client.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-09-27 — Initial. One service-role client for agents that call
 *     callAITask() (_shared/aiConfig.ts) but receive no Supabase client from
 *     their caller (nlu-agent, intent-classifier, llm-response-generator).
 *     The registry tables (ai_model_catalog / ai_task_route / ai_task_route_step)
 *     and the usage ledger (ai_model_metrics) are readable/writable by the
 *     service role only (RLS), so a user-scoped client cannot be used here.
 *     Same env-based creation as intent-classifier's registry loaders.
 *     Returns null when the credentials are missing; callers keep their
 *     existing no-LLM fallback in that case.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__db-ssot__ai-registry-client.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```
