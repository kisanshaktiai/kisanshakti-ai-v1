# Archived comments - `supabase/functions/_shared/embeddingProvider.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `export interface EmbeddingProvider {`

```text
/**
 * embeddingProvider.ts — Embedding provider abstraction (RAG Stage 2).
 *
 * ARCHITECTURE RULE (master prompt §15/§16): the provider is replaceable.
 * Nothing outside this file may call an embedding API directly. Retrieval,
 * ingestion and general-chat depend only on the EmbeddingProvider interface.
 *
 * Current dev provider: Cohere embed-multilingual-v3.0 (1024 dims — matches
 * rag_chunks.embedding vector(1024)). Trial key = ingestion + internal
 * testing only (non-production per Cohere terms).
 *
 * To swap providers (e.g. self-hosted BGE-M3, 1024 dims): implement the
 * interface, change getEmbeddingProvider(), re-embed corpus. No schema or
 * caller changes.
 */
```
