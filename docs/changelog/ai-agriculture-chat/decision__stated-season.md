# `supabase/functions/ai-agriculture-chat/decision/stated-season.ts`

2026-12-29 - New. A field without a running crop season got one fixed sentence for every question (26 of 35 fields).
- A question that needs no standing crop (variety, seed treatment, sowing, price) is answered at once from the approved rules and facts.
- Any other question: the chat asks for crop, date and, when the crop is grown in more than one way, the method. The first question is kept
  and answered as soon as the facts are known (`stated_season` in the session's `decision_tracking`).
- The AI only reads the farmer's words. The crop and method must be on the database lists, the quoted words must stand in the message, a
  future date is read as last year's day, and a date older than one and a half seasons is asked again.
- The stage comes from `resolve_crop_phenology`, the same database calendar as for recorded crops.
- Nothing is written to the land or to a schedule. A recorded running season always comes first.

With it: `runtime/phenology-reconciler.ts` no longer lets a stored calendar stage compete from resolver version 10 on, and heat units
count only for a stage that the crop's age allows. `decision/question-lane.ts`: with no standing crop, work at sowing is "now", later work "later".
