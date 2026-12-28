// decision/field-facts.ts: waiting days shown to the farmer come only from rows whose number belongs to one product.
import { deepStrictEqual } from 'node:assert/strict';
import { waitingPeriods } from '../../../../supabase/functions/ai-agriculture-chat/decision/field-facts.ts';

Deno.test('the longest stored period of a product counts, whatever its spelling', () => deepStrictEqual(
  waitingPeriods([{ active_ingredient: 'Cartap Hydrochloride 4G', phi_days: 32 }, { active_ingredient: 'Cartap  hydrochloride 4G (granules)', phi_days: 47 }]),
  [{ product: 'Cartap Hydrochloride 4G', days: 47 }]));
Deno.test('a row with several products or without a number is left out', () => deepStrictEqual(
  waitingPeriods([{ active_ingredient: 'Mancozeb 75 WP | Propiconazole 25 EC', phi_days: 30 }, { active_ingredient: 'Pendimethalin pre-em + Pinoxaden post-em', phi_days: 131 },
    { active_ingredient: 'Sulphur 80% WG', phi_days: 0 }, { active_ingredient: null, phi_days: 5 }]), []));
Deno.test('a ready mix is one product', () => deepStrictEqual(
  waitingPeriods([{ active_ingredient: 'Cymoxanil 8 + Mancozeb 64 WP', phi_days: 10 }]), [{ product: 'Cymoxanil 8 + Mancozeb 64 WP', days: 10 }]));
