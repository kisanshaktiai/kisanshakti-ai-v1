# Archived change log — `supabase/functions/ai-agriculture-chat/agents/advisor-card.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
// 2026-12-26 UTC — EVIDENCE LEVEL. When the brain's evidence for the cause is below its settings (opts.evidence.level = 'LIKELY')
//   the farmer still gets the card: the cause is marked as likely, the other signs of that cause are listed to check, and a
//   product of a chemical input class (system_config `evidence_caution_gate`) is held back with its dose. Non-chemical
//   advice (fertiliser due, water, cultural, biological) is shown as it is.
// 2026-12-25 UTC — a rule whose waiting-period status is listed in the system_config row `phi_warning_gate` gets that row's warning
//   sentence as its first safety line, and no day count is printed for it. The status is read from the rule row by rule_id.
// 2026-12-13 UTC — a card line already said by an earlier line (how_lines inside how_to_fix, a note repeating the
//   action) is dropped before the card is returned; the farmer read the same sentence twice. Audit 12 Dec, cause 7.
// 2026-12-12 07:30 UTC — secondary decisions arrive flat from buildSecondaryDecisions() (action_text on the entry), so they now reach extras;
//   on a rule-built decision the product line is the rule's active_ingredient only (product_name there is a caller-made label). Live trace 2026-12-12 01:53 UTC.
// 2026-10-06 10:30 UTC — numbers in reason/cause/options/extras now count as DB facts for the explainer number check.
```
