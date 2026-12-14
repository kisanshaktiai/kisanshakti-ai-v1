/**
 * OBSERVATION_SELECTOR_CONTRACT — regression tests
 *
 * CHANGE LOG (newest first):
 *   2026-12-03 18:19 UTC — Cover short knowledge replies and safe empty-decision escalation; update outdated expectation.
 *   2026-07-09 13:58 UTC — Added response-derived mapped_observation
 *     regressions for empty DECISION_PROVIDED stage fallback.
 */

import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { ensureObservationSelectorContract } from '../../../../supabase/functions/ai-agriculture-chat/runtime/observation-selector-contract.ts';

function emptyStageFallback(mappedObservation?: string) {
  return {
    type: 'DECISION_PROVIDED',
    decision_output: {
      status: 'STAGE_FALLBACK',
      actions_returned: [],
      metadata: {
        ...(mappedObservation ? { mapped_observation: mappedObservation } : {}),
        rules_matched: 0,
      },
    },
    metadata: {},
  } as any;
}

Deno.test('OBS_SELECTOR · empty DECISION_PROVIDED degrades when mapped_observation exists in response', async () => {
  const response = emptyStageFallback('OBS_RICE_NO_EMERGENCE');

  const result = await ensureObservationSelectorContract(response, {
    supabase: {},
    cropCode: 'Rice',
    growthStage: 'transplanting',
    language: 'mr',
    traceId: 'trace_contract_response_derived_obs',
    intentCode: 'DIAGNOSTIC_INQUIRY',
    daysSinceSowing: 31,
    realObservationCount: 0,
  });

  assertEquals(response.type, 'DIAGNOSTIC_ESCALATION');
  assertEquals(response.metadata.orchestrator_type, 'DIAGNOSTIC_ESCALATION');
  assertEquals(response.metadata.observation_required, false);
  assertEquals(response.metadata.confirmed_observation_count, 1);
  assertEquals(result.reason, 'true_escalation_no_db_clarification');
});

Deno.test('OBS_SELECTOR · empty DECISION_PROVIDED escalates without inventing advice when no observations or DB options exist', async () => {
  const response = emptyStageFallback();

  const result = await ensureObservationSelectorContract(response, {
      supabase: {},
      cropCode: 'Rice',
      growthStage: 'transplanting',
      language: 'mr',
      traceId: 'trace_contract_true_leak',
      daysSinceSowing: 31,
      realObservationCount: 0,
  });
  assertEquals(response.type, 'DIAGNOSTIC_ESCALATION');
  assertEquals(response.metadata.graph_reason, 'EMPTY_DECISION_NO_DB_OPTIONS');
  assertEquals(response.metadata.confirmed_observation_count, 0);
  assertEquals(response.decision_output.actions_returned, []);
  assertEquals(result.reason, 'true_escalation_empty_decision');
});

Deno.test('OBS_SELECTOR · short DB knowledge reply is preserved without querying diagnostic options', async () => {
  const response = {
    ...emptyStageFallback(),
    decision_output: {
      knowledge_result: { handled: true, response: 'Crop: Jowar', authority_status: 'VERIFIED' },
      metadata: { response_source: 'KNOWLEDGE_PLANE' },
    },
    communication: { main_message: { full_text: { en: 'Crop: Jowar' } } },
  };
  const result = await ensureObservationSelectorContract(response, {
    supabase: { from() { throw new Error('Knowledge response must not query diagnostic options'); } },
    cropCode: 'jowar', growthStage: 'seedling', daysSinceSowing: 24,
    intentCode: 'GENERAL_CROP_INFO', language: 'mr', realObservationCount: 0,
  });
  assertEquals(response.type, 'DECISION_PROVIDED');
  assertEquals(response.communication.main_message.full_text.en, 'Crop: Jowar');
  assertEquals(result.reason, 'knowledge_response_present');
});

Deno.test('OBS_SELECTOR · empty provider result cannot bypass the empty-decision contract', async () => {
  const response = emptyStageFallback();
  response.decision_output.knowledge_result = { handled: true, response: '   ' };
  response.decision_output.metadata.response_source = 'KNOWLEDGE_PLANE';
  const result = await ensureObservationSelectorContract(response, {
    supabase: {}, cropCode: 'jowar', growthStage: 'seedling', daysSinceSowing: 24,
    intentCode: 'GENERAL_CROP_INFO', language: 'mr', realObservationCount: 0,
  });
  assertEquals(response.type, 'DIAGNOSTIC_ESCALATION');
  assertEquals(result.reason, 'true_escalation_empty_decision');
});

Deno.test('OBS_SELECTOR · source tag alone does not exempt an unbacked decision', async () => {
  const response = emptyStageFallback();
  response.decision_output.metadata.response_source = 'KNOWLEDGE_PLANE';
  const result = await ensureObservationSelectorContract(response, {
    supabase: {}, cropCode: 'jowar', growthStage: 'seedling', daysSinceSowing: 24,
    intentCode: 'GENERAL_CROP_INFO', language: 'mr', realObservationCount: 0,
  });
  assertEquals(response.type, 'DIAGNOSTIC_ESCALATION');
  assertEquals(result.reason, 'true_escalation_empty_decision');
});