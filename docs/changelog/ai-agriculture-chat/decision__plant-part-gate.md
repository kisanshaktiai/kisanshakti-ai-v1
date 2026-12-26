# Archived change log — `supabase/functions/ai-agriculture-chat/decision/plant-part-gate.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-12-22 UTC — New. PLANT-PART GATE for observation cards: a card about a plant part is not offered
 *   while that part does not exist on the crop.
 *
 * PLANT-PART GATE
 * ───────────────
 * Each askable sign may name the plant part on which the farmer sees it
 * (observation_master.visible_plant_part). Each stage of a crop lists the parts that exist on the plant in
 * that stage (crop_stage_plant_part, one sourced row per stage and part). A card is dropped only when every
 * one of these is true:
 *   - system_config.plant_part_gate.enabled is true;
 *   - the sign names a part, and the part is not in system_config.plant_part_gate.ungated_parts
 *     (signs seen on the field or the soil, not on a plant part);
 *   - the crop's stage chain is classified, the current stage is one of its classified stages, and at
 *     least one stage of this crop lists the part;
 *   - the current stage does not list the part;
 *   - no stage that lists the part is open on this day, counting the current stage's
 *     crop_stage_master.boundary_grace_days on both sides (when the day is unknown, the current stage's
 *     own day window is used instead).
 * Anything unknown — no part on the sign, an unclassified stage, an unknown stage, crop or cultivation
 * method, a load error, a missing config row — keeps the card. All words and values are data: no part,
 * crop or stage name is written here.
```
