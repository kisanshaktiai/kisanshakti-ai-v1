/**
 * CONFIRMED CAUSE, NO ADVICE reply — regression tests
 *
 * CHANGE LOG (newest first):
 *   2026-12-22 UTC — Initial. Live trace_mxz0geof_u3aj7q: cause confirmed, no linked rule applied, the farmer
 *     was asked again what he sees.
 */

import { strictEqual, deepStrictEqual } from 'node:assert/strict';
import {
  buildConfirmedCauseNoAdviceReply,
  renderConfirmedCauseReply,
} from '../../../../supabase/functions/ai-agriculture-chat/decision/confirmed-cause-reply.ts';

function fakeDb(row: Record<string, unknown> | null, fail = false) {
  const calls: any[] = [];
  return {
    calls,
    from(table: string) {
      const q: any = {
        select: () => q,
        eq: (c: string, v: unknown) => { calls.push([table, c, v]); return q; },
        maybeSingle: () => Promise.resolve(fail ? { data: null, error: { message: 'boom' } } : { data: row, error: null }),
      };
      return q;
    },
  };
}
// Made-up words: the test must not depend on any real language text.
const T = {
  confirmed_cause_no_advice_en: 'EN cause={cause} crop={crop} day={das}',
  confirmed_cause_no_advice_xx: 'XX {cause} / {crop} / {das} / {cause}',
};
const ROW = { hypothesis_id: 'H1', cause_name_en: 'Cause EN', cause_name_xx: 'Cause XX' };

Deno.test('render fills every placeholder, repeated ones too; unknown day becomes a dash', () => {
  strictEqual(renderConfirmedCauseReply('{cause}|{crop}|{das}|{cause}', { cause: 'C', crop: 'K', das: 7 }), 'C|K|7|C');
  strictEqual(renderConfirmedCauseReply('{das}', { cause: 'C', crop: 'K', das: null }), '-');
});

Deno.test('farmer language sentence and cause name are used when both exist', async () => {
  const db = fakeDb(ROW);
  const r = await buildConfirmedCauseNoAdviceReply({ supabase: db, hypothesisId: 'H1', cropCode: 'CropZ', language: 'XX', daysSinceSowing: 22, templates: T });
  strictEqual(r?.lang_used, 'xx');
  strictEqual(r?.text, 'XX Cause XX / cropz / 22 / Cause XX');
  strictEqual(r?.cause_name, 'Cause XX');
  deepStrictEqual(db.calls, [['hypothesis_master', 'hypothesis_id', 'H1']]);
});

Deno.test('no sentence for the language → English sentence with the English cause name', async () => {
  const r = await buildConfirmedCauseNoAdviceReply({ supabase: fakeDb(ROW), hypothesisId: 'H1', cropCode: 'cropz', language: 'yy', daysSinceSowing: 3, templates: T });
  strictEqual(r?.lang_used, 'en');
  strictEqual(r?.text, 'EN cause=Cause EN crop=cropz day=3');
});

Deno.test('cause has no name in the farmer language → English name inside the farmer-language sentence', async () => {
  const r = await buildConfirmedCauseNoAdviceReply({ supabase: fakeDb({ hypothesis_id: 'H1', cause_name_en: 'Cause EN' }), hypothesisId: 'H1', cropCode: 'cropz', language: 'xx', templates: T });
  strictEqual(r?.text, 'XX Cause EN / cropz / - / Cause EN');
});

Deno.test('nothing is invented: no sentence, no cause id, no cause row, no cause name or an error → null', async () => {
  strictEqual(await buildConfirmedCauseNoAdviceReply({ supabase: fakeDb(ROW), hypothesisId: 'H1', cropCode: 'c', language: 'xx', templates: {} }), null);
  const noCall = fakeDb(ROW);
  strictEqual(await buildConfirmedCauseNoAdviceReply({ supabase: noCall, hypothesisId: '', cropCode: 'c', language: 'xx', templates: T }), null);
  strictEqual(noCall.calls.length, 0);
  strictEqual(await buildConfirmedCauseNoAdviceReply({ supabase: fakeDb(null), hypothesisId: 'H1', cropCode: 'c', language: 'xx', templates: T }), null);
  strictEqual(await buildConfirmedCauseNoAdviceReply({ supabase: fakeDb({ hypothesis_id: 'H1' }), hypothesisId: 'H1', cropCode: 'c', language: 'xx', templates: T }), null);
  strictEqual(await buildConfirmedCauseNoAdviceReply({ supabase: fakeDb(ROW, true), hypothesisId: 'H1', cropCode: 'c', language: 'xx', templates: T }), null);
});
