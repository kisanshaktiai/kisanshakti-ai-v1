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

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 281, above: `if (!_likely && opts.supabase) {`

```text
  // 2026-12-27 — SPRAY CHECKS (decision/spray-gate.ts). The cause is clear, but a pesticide is not shown as ready to
  // use while its threshold is not checked or a block rule applies. The same holds for the notes of other rules.
```

### Line 256, above: `const _likely = opts.evidence?.level === 'LIKELY';`

```text
  // 2026-12-27 — UNCLEAR CAUSE: the whole advice waits, whatever its kind: product, dose, fertiliser, organic option,
  // the notes of other rules and the science lines. Only the likely cause and the signs to check are shown.
```

### Line 228, above: `const gate = readPhiWarningGate();`

```text
  // 2026-12-25 — WARNING LINE. When the rule's waiting-period status is one the owner opened in system_config
  // (`phi_warning_gate`), the farmer is told that the label states no waiting period, and no day count is shown.
```

### Line 183, above: `export function dropRepeatedLines(c: { what_happened: string; why: string; how_to_fix: string; how_lines: stri`

```text
/**
 * The card is read top to bottom: what happened → why → how to fix → how lines → notes. A line whose whole text is
 * already inside an earlier line adds nothing for the farmer, so it is dropped. Nothing is reworded.
 */
```

### Line 116, above: `const failures: string[] = Array.isArray(a.failure_indicators) ? a.failure_indicators.filter((s: unknown) => t`

```text
  // 2026-09-09 — EXPLAINABILITY: failure_indicators tell the farmer what "not working" looks like; alternatives and
  // organic_alternative are DB-authored options; ROI/cost are the economics the row carries. All were being dropped.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 241, above: `let _productWithheld = false;`

```text
  // 2026-12-26 — EVIDENCE LEVEL. Likely-only evidence: the farmer still gets the answer, but it says so, lists what
  // to check, and a chemical product is not given with a dose until the problem is confirmed.
```
