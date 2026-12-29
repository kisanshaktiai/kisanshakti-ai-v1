# Archived comments - `supabase/functions/_shared/rerankProvider.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `export interface RerankHit {`

```text
// REPO: kisanshaktiai/kisanshakti-ai-v1  BRANCH: kisanshakti-ai-update  (NEW FILE)
// PATH: supabase/functions/_shared/rerankProvider.ts
//
// CHANGE LOG
// 2026-09-21 — RAG PHASE 0 (design v2 §4.3): cross-encoder reranker behind the
//   same replaceable-provider shape as embeddingProvider.ts. Retrieval depends
//   only on the RerankProvider interface; nothing outside this file calls a
//   rerank API. The current provider is Cohere Rerank v3.5 (multilingual), read
//   through the same server-side key the embedding provider already uses, so no
//   new secret is introduced. To swap (for example a self-hosted
//   bge-reranker-v2-m3): implement the interface, change getRerankProvider().
```
