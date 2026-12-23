# Chat working steps — what the server must send

The farmer app (branch `living-farm-ui`) can show what the decision brain is doing while the farmer waits,
and can show "what this answer is based on" under an answer. The app side is built
(`src/hooks/useChatWorkingSteps.ts`, `src/components/chat/ChatWorkingSteps.tsx`). Until the server sends
the messages below, the chat looks exactly as before: one thinking line, no extra button.

## 1. What the app sends

Every question sent from the main chat box to `ai-agriculture-chat` or `ai-general-chat` now carries one
extra top-level field in the request body:

    "progressChannel": "<uuid made by the app for this one question>"

A server that ignores the field keeps working.

## 2. Live steps (while the farmer waits)

Broadcast on the Supabase Realtime channel named `chat-steps:<progressChannel>`, event name `step`:

    { "key": "weather", "state": "start" }
    { "key": "weather", "state": "done", "detail": "32° · 7 दिवस पाऊस नाही" }

- `key`: lower-case letters, digits and `_`, at most 40 characters. The app has words (en, hi, mr) for:
  `understand`, `land`, `crop`, `weather`, `satellite`, `soil`, `schedule`, `rules`, `knowledge`,
  `market`, `products`, `photo`, `write`. A key the app has no words for is not shown, so a new key
  needs its words added to `src/i18n/locales/<lang>/chat.json` under `chat.working.doing` and `chat.working.done`.
- `state`: `start` when the step begins, `done` when it ends. A new `start` closes the step before it.
- `detail` (optional, only with `done`): short text already in the farmer's language, at most 80 characters;
  what was actually found (field name and area, crop and day, the weather reading). The app shows it as is.
- Send a step only when that work really runs for this question. At most 12 steps are shown.
- A failed broadcast must never fail the answer.

## 3. Stored steps (for "what this answer is based on")

In the final JSON answer, and in the `metadata` of the stored assistant message row:

    "metadata": { "working_steps": [ { "key": "land", "detail": "…" }, { "key": "weather", "detail": "…" } ] }

When this list is present the app uses it; when it is absent the app keeps the steps it saw live, and
stores them only in the phone's local copy of the chat.

## 4. Privacy note

A broadcast channel is readable by anyone who knows its name. The name holds a random id made for one
question and is never shown, and `detail` should hold nothing beyond what the farmer's own answer shows.
