# `supabase/functions/ai-agriculture-chat/decision/land-room.ts`

2026-12-29 - New (owner's rule: every land has its own chat room; the land's record decides, not the farmer's memory). It replaces the short-lived
`stated-season.ts`, which asked the farmer for crop and date.
- Running schedule: which crop, variety, age, stage, area, soil, water and greenness come from this land's record.
- No running schedule: "no crop in this land now", with the last season. A cancelled schedule is no season. A season that closed without a harvest says so.
  A crop that is only a label on the land is shown as "dates not recorded". A problem question gets the same true answer, never a guess.
- Next crop: rotation rules (`decision_rules`, category `crop_rotation`, `conditions_json`), then other kinds of crop whose sowing time is open or near
  (`crop_sowing_window`). Left out: the same crop, a crop that must not follow, a time that has passed, seedlings that cannot be ready, irrigated or
  summer crops on rainfed land, rules of another zone, green manure for low nitrogen without a real soil test.
- Soil rows marked SEEDED_PLACEHOLDER or taken from SoilGrids are never shown as a soil test.
- The AI only sorts the question. Sentences and settings are `system_config.land_room_texts` and `land_room_settings`; without them the chat works as before.
- `tests/edge/ai-agriculture-chat/tests/land-room_test.ts`
