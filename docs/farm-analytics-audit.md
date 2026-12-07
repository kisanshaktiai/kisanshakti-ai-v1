# Farm analytics audit and repair

## Confirmed findings
- The active page used direct browser reads of private analytics relations. Zero-row public-client probes reproduced permission failures; a real farmer session was unavailable, so signed-in failure details remain unverified.
- The hook threw on any section error; the page ignored the error and presented a misleading no-land state.
- Global limits could omit individual lands and truncate tasks, decisions or satellite history.
- Active crop identity came from retained land pointers rather than independently verified active schedules.
- Recorded spending was hidden without a yield estimate; incomplete farm estimates appeared as complete totals.
- Undated completed tasks were counted as on time, terminal tasks could appear overdue, and historical water rows were labelled “today”.
- Read-only database inspection returned no financial transaction records. The deployed constraint supports `income` and `expense`; the repair does not invent entries or interpret schedule estimates as spending.

## Implementation
- Add read-only `lands-api?action=analytics&range=...`, using the existing verified caller guard. Farmer/tenant identity is not accepted from query parameters.
- Read only owned active, nondeleted lands. Resolve the latest active owned schedule per land; use its exact crop UUID and schedule ID.
- Page record collections; read latest state/weather/soil independently per authorized land with bounded concurrency. Return explicit unavailable-section metadata and no-store responses.
- Replace browser analytics queries and land-cache dependencies with this action, scoped in the client cache by farmer and tenant.
- Show recorded income, expenses, net cash flow, monthly records, expense groups, incremental transaction lists and recorded harvest outcomes. Keep currencies separate; label cash flow as distinct from accounting profit; disclose unallocated/excluded records.
- Keep model-backed crop-cycle estimates separate, display estimate coverage and field evidence dates, and preserve missing values.
- Preserve existing crop/land selection, localization and agronomy. No schema, RLS, migration or database-data changes.

## Validation
- 54 targeted tests pass: finance arithmetic, currency separation, missing values, task timeliness, tenant/land scoping, spoofed parameters, source failure isolation, paging and translation-bundle parity.
- Targeted analytics lint: zero errors/warnings.
- `deno check index.ts` from `supabase/functions/lands-api`: passes.
- Automatic preview validation: build OK.
- Isolated simulated report and full-page layouts checked at 350×740 and 1280×1800; land selection works, no horizontal overflow or browser runtime errors. These are presentation checks, not a real farmer data read.

## Remaining release requirements
- Deploy the updated lands-api before the new client action can work against the connected external backend. No deployment or publication was performed in this request.
- Verify a real signed-in farmer report and read-back; the user-managed Supabase authentication cannot mint a sandbox session. No credentials were requested.
- The existing database must contain actual financial entries/harvest outcomes before those sections can show business results. This request adds no entry form, generated data or new agronomic forecasts.
