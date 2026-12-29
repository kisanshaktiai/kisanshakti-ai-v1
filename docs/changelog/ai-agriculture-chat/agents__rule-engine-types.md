# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/rule-engine-types.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-09-26 21:15 UTC — Added optional FieldConditions.nitrogen_dosage and RuleResult.scientific_basis (both DB/JSONB-populated at runtime) to satisfy call sites that already set them. Note: ApplicationDetails.cause is added separately where PrimaryDecision constructs application_details literals with an extra 'cause' field.
//   2026-09-26 16:15 UTC — Added optional scientific_source to RuleResult (DB-populated field read by symbolic-rules-bridge.ts's convertToRuleResult); widened ActionType to accept runtime DB string values; ActionTiming.reason/ApplicationDetails.application_method now accept null; made ApplicationDetails.quantity_per_acre/total_quantity/water_requirement optional; BlockedAction fields relaxed to optional with legacy blocked_by alias; added FieldConditions.ndvi_trend. No existing required field types changed for already-populated call sites.
//   2026-09-26 15:50 UTC — Added soil_organic_carbon to FieldConditions; made WeatherForecast core fields optional and added alternate shape fields (rain_probability, suitable_for_spraying, risk_factors); added product_name/product_type/weighted_confidence/normalized_score/success_indicators to layered_rule_result.primary_decision, matched_responses, and primary_matched_response, and widened their action_type to ActionType; added optional priority to PrimaryDecision; added 'PARTIAL' to DecisionStatus.
//   2026-09-26 15:42 UTC — Added optional DB/JSONB-populated fields to ApplicationDetails, PrimaryDecision, DecisionOutput, SecondaryAction, RuleResult, RecommendationDetails; added 'CULTURAL' to ProductType; added optional soil_phosphorus_state/soil_potassium_state to FieldConditions; re-exported FarmerCommunication from communication-types.ts for legacy import paths. No existing field types changed.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__rule-engine-types.md; no code changed.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 140, above: `infestation_level_percent?: number;`

```text
  /**
   * 2026-08-30: declared to match the existing runtime contract — written at
   * orchestrator.ts and read at rule-engine-executor.ts. It was previously an
   * undeclared excess property that only survived because the bundler strips
   * types without checking them.
   */
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 130, above: `affected_area_percent?: number;`

```text
  /**
   * 2026-08-30: now optional. `undefined` means the affected area is genuinely
   * unknown, which is what triggers Q_AFFECTED_AREA in rule-module-resolver.
   * Callers must not substitute a default.
   */
```
