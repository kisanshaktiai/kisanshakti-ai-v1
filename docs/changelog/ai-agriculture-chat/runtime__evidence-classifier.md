# Change log — `supabase/functions/ai-agriculture-chat/runtime/evidence-classifier.ts`

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
// 2026-09-04 — ^AFFECTED_PART_ added: induction enrichment emits plant-part
// descriptors (AFFECTED_PART_LEAF …) alongside SEVERITY_*; they are metadata,
// not evidence. Live DB: 0 observation_master codes start with affected_part_.
// (^DISTRIBUTION_ deliberately NOT added: distribution_variability is a real code.)
```
