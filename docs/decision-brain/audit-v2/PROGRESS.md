# Progress (audit v2)

The audit changed no app code. Step 0 (safety fixes) changes the chat code on the branch. The database and the live function are unchanged.

| Step | State |
|---|---|
| Baseline: repo head `7c4ac59` (branch `living-farm-ui`). Live function is version 187, deployed 27 Dec 15:32 IST, older than the head | done |
| Offline runner (`tests/edge/ai-agriculture-chat/harness/offline/`) | done |
| 33 stored wheat cases and all 440 crop causes as full turns | done |
| Line-by-line reading of `orchestrator.ts` and `index.ts` | done |
| Database, conversations, farm data, question coverage, technology research | done |
| Independent attempt to disprove each critical bug | done for B1 to B16 |
| Reports: `PIPELINE_MAP`, `DATA_GAPS`, `TARGET_DESIGN`, `PLAN` | done |
| Report: `AUDIT_REPORT` | done |
| Owner's approval of Step 0 | given on 27 December 2026 |
| Step 0: code, SQL files, tests (`STEP0_REPORT.md`) | done on the branch, not deployed |
| Step 0: run SQL files, approve the first-aid text, deploy | waiting for the owner |
| Decision brain repair in the present code (`BRAIN_REPAIR_REPORT.md`), asked for on 28 December 2026 | done on the branch, not deployed |
| Steps 1 to 6 of `PLAN.md` | most of steps 1, 2 and 4 is now done inside the present code instead of a new path. The rest is not started |
