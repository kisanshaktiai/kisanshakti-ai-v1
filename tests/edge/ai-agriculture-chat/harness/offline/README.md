# Offline chat runner

Sends full farmer turns through the real `ai-agriculture-chat/index.ts`. No network, no live chat, no database write.

```bash
deno run -A --no-lock --no-check --node-modules-dir=none \
  --import-map=tests/edge/ai-agriculture-chat/harness/offline/import_map.json \
  tests/edge/ai-agriculture-chat/harness/offline/run-turns.ts <dbDir> <absolute path to cases.json> <outDir>
```

- `<dbDir>` holds one JSON export per table, for example `decision_rules.json`. It has farm data, so **never commit it**.
- `cases-questions.json` holds 24 questions that report no problem (price, weather, variety, when to spray ...). `picks` are the numbers a small AI model chose from the approved list; they belong to the rule tables of 28 December 2026.
- `count` in a case answers the pest-count question: `reached` (default), `below` or `not_done`.
- `OFFLINE_EXPERT` = a file `{"case id": {"facts":[{"n":1,"fit":0.9}]}, "case id#text": {"answer":[{"text":"..."}]}}` plays the AI of `decision/expert-answer.ts`. Without it that step fails, as when the AI is down.
- `cases-critical.json` holds the cases named in `docs/decision-brain/audit-v2/AUDIT_REPORT.md` section 2, and `N01` to `N14`: typed "not ..." and "don't know" replies while cards are open, and sentences that must not raise a poisoning alarm. It has no farm data.
- The AI is scripted: each case says which question type and signs a perfect AI would read. So a wrong result is the brain's fault. The runner does not measure how well the AI understands.
- The AI that words the reply fails by default, so replies show the plain fallback text. Give `words` in a turn to script it.
