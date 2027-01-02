# Land session error during workspace switching
- [x] Trace the 15:29 land refusal to alert enrichment continuing after switching to Customer; confirm the database correctly permits farmer reads only in Farmer mode.
- [x] Pause farmer reads before role switching, cancel pending shared land reads, and discard stale alert results without changing server permissions or agronomy.
- [x] Preserve offline lands after a failed or cancelled download; verify session and switch regressions plus the Customer screen with a simulated phone-sized session.
- [ ] Verify a real farmer-to-Customer switch in the user's session: external farmer sign-in is unavailable in the sandbox.
- [x] 2027-01-02 repeat report: a simulated switch is clean on the current version and reproduces the error on the live site, which predates the fix.
- [x] Apply the same rule to schedules, field conditions, farmer chat and scans, profile/subscription reads and sign-out; simulated switch shows no refusal reaching the app.
- [ ] Publish so the live site gets the switch fix (user action).

# WhatsApp link consistency
- [x] Audit all app WhatsApp entry points; preserve the provider card's user-confirmed recipient selection.
- [x] Centralize wa.me URL formatting and replace old api.whatsapp.com links without changing message content or access rules.
- [x] 45 targeted tests pass; sample provider-card button checked at 394×732 and 1280×1800 without sending messages; preview build OK.

# Signed-out profile-location session error
- [x] Trace reported tenant-config refusal to automatic profile-location reads before sign-in.
- [x] Skip signed-out private requests centrally and isolate asynchronous address results by session; retain genuine server authentication refusals.
- [x] 44 session/location/PIN regressions pass; phone-sized signed-out startup sends no private profile/session requests and has no page errors. No deployment or database changes.

# PIN refusal reporting
- [x] Reproduce handled wrong-PIN UI; trace recurrent crash report to the HTTP refusal rather than a blank screen.
- [x] Add opt-in form failure envelopes in shared authentication response handling; retain all credential checks, lockouts, legacy statuses and actual service errors. No database changes.
- [x] Deploy tenant-config and farmer-auth; both live form probes deny a nonexistent number without a session (200 success:false), while legacy probes remain 401. Real preview at 402×725 shows localized retry guidance, cleared/enabled PIN input and no runtime error.
- [x] 12 UI regressions and 5 response tests pass; both Deno entry checks pass with automatic dependency resolution; preview build OK. Test-file lint passes; auth service retains the same 14 pre-existing lint errors.

# Farm analytics data wiring
- [x] Audit all active analytics sections; confirmed blocked direct reads, misleading empty state, truncated histories, stale crop pointers and unsupported timeliness; no financial transactions currently recorded.
- [x] Wire read-only verified lands-api analytics action and recorded finance/harvest reporting; separate currencies, actuals, estimates, missing records and partial failures without DB/agronomy changes.
- [x] 54 targeted tests pass; analytics lint clean, lands-api Deno check and preview validation pass; isolated 350×740/1280×1800 report and land-selection checks show no overflow/runtime errors.
- [ ] Deploy updated lands-api analytics action: not deployed in this request.
- [ ] Verify real signed-in analytics reads: user-managed Supabase cannot mint a sandbox session; simulated UI checks are not live farmer-data verification.
- [x] Resolve the pre-existing market-price-intelligence Deno errors reported by the preview build without changing market behavior; `deno check index.ts` passes.

# Land crop filter repair
- [x] Audit filters, active count, grid/list crop labels and empty-filter state; replace retained crop text with active owner-scoped schedules without database or agronomy changes.
- [x] Four crop-presence regressions pass; simulated filters and schedule crop labels verified at 394×732; new modules lint clean and preview build OK. Existing lint errors remain in page/service any types.
- [ ] Verify filters against a real signed-in farmer's schedules: user-managed Supabase cannot mint a sandbox session. No database changes or deployment performed.

# Chat empty-response repair
- [x] Identify the short DB knowledge reply rejected by the observation contract; preserve it without changing agronomy or database data.
- [x] Replace the empty-decision throw with existing DB rescue and safe escalation.
- [x] Five response-contract regressions pass; full chat function Deno check and preview build pass; deployed ai-agriculture-chat and malformed-token probe returns 403 INVALID_TOKEN.
- [ ] Verify a signed-in chat response: external user-managed farmer session is unavailable in this sandbox.

# Profile save repair
- [x] Replace farmer profile direct reads/writes with verified-session service actions; no farmer/tenant identity accepted from the form.
- [x] Repair avatar profile writes, offline profile sync, saved-address fallback and greeting state; provider/account flows already use verified server writers.
- [x] Preserve trigger-managed profile fields across partial farmer writes; 28 profile/account/provider tests and both Deno entry-point checks pass, preview build OK.
- [x] Deploy farmer-auth and tenant-config; final fake-session/spoofed-ID update probes return 401 session_required on both services. No database changes made.
- [ ] Verify a real signed-in profile save/read-back: external user-managed farmer authentication cannot be minted in this sandbox.

# Full-screen camera wording
- [x] Add Marathi and Hindi wording for the full-screen camera screen's starting message, shutter and switch-camera labels.
- [x] Guard the keys with a regression test; 4 wording checks pass, type-check clean, preview build OK.

# General Scan registration failure
- [x] Confirm live photo triggers still require a land and reject General Scan with NULL land_id.
- [x] Preserve identity checks and report a specific setup error with localized recovery instead of generic photo failure.
- [x] Read chat, InstaScan, schedule photos, growth tracking, satellite prompts, offline retries, legacy processing and all three live photo triggers; add land recovery for bound-camera General Scan failures and test error propagation.
- [ ] Enable General Scan persistence: awaiting permission to update only photo ownership triggers and the storage-path constraint; no database changes performed.

# Compact schedule top bar
- [x] Move saved crop, land, variety and sowing/harvest summaries into the top bar; remove duplicate content below.
- [x] Verify isolated compact layout at 394×732 and 1280×1800 with no horizontal overflow; 11 schedule regressions pass and preview build OK. Signed-in full-page verification remains unavailable with external unmanaged authentication.

# Soil source configuration error
- [x] Confirm ENGINE_NOT_CONFIGURED is the missing SOILGRIDS_SOURCE_VERSION gate, not a land-ownership failure.
- [x] Prevent known configuration-blocked fetches while preserving saved-report reads, back navigation, and retries for unknown readiness.
- [x] Set SOILGRIDS_SOURCE_VERSION to the operator-confirmed soilgrids-2.0-2020 and redeploy lands-api; unauthenticated soil read returns 401.
- [ ] Verify authenticated soil job completion/read-back: external unmanaged farmer authentication is unavailable.

# Schedule graphical view
- [x] Remove the pending-sections notice and preserve the Basic view.
- [x] Add a Beta horizontal biological-stage timeline from saved DB stage metadata, with stage-only tasks and existing actions.
- [x] Test grouping, unknown stages and repeated-picking isolation; 11 regressions passed, new modules lint clean, preview build OK; isolated navigation verified at 394×732 and 1280×1800.
- [ ] Verify signed-in stage navigation and task completion read-back: external unmanaged farmer session unavailable; isolated sample-task checks do not verify the authenticated flow.

# Schedule availability repair
- [x] Move review loading to the owner-checked schedules-api read route; deployed only schedules-api. 24 regressions passed, preview build OK, and unauthenticated/invalid-token probes return 401. Authenticated read-back remains blocked by the unavailable external farmer session below.
- [x] Confirm activation blockers reject repeated-picking and missing-variety-evidence plans before persistence; no review-only flow exists.
- [x] Create approved server-only review ledger, owner-scoped save/list paths and durable localized review screen; isolate selections from executable tasks and quantities. 22 safety/isolation tests passed; review module typecheck and mobile controls passed.
- [x] Preserve repeated-picking phases rather than truncating/merging them at first maturity; activation still requires verified recurrence evidence.
- [ ] Finish release eligibility integration: concurrent edits added a new pre-baseline release gate importing missing scientific-release-gate.ts, blocking function validation and draft generation. Preserve those edits until their owner completes them.
- [ ] Verify authenticated staging creation/read-back and safe production release: external unmanaged farmer session unavailable; no deployment performed.

# Market appearance refinement
- [x] Remove accent-filled card hover and unify neutral Market control states.
- [x] Refine mobile card hierarchy, filter alignment, and price-detail spacing without changing data logic.
- [x] Verify isolated card hover/detail controls at 394×684 and 1280×1800; 19 market regressions passed and preview build is OK. Existing lint errors remain in Market page data typings; signed-in whole-page verification remains blocked by external unmanaged authentication (tracked below).

# Camera consolidation
- [x] Fix shared capture translations, mobile dialog, preview lifecycle, and empty-land exit.
- [x] Route active diagnostic camera entry points through the shared capture tool; retire unused cameras and direct growth upload path.
- [x] Verify photo identity isolation with regressions and retain private, land-bound uploads.
- [x] Run camera regressions and verify mobile/gallery preview and desktop fit (15 tests passed).
- [ ] Authenticated native-camera/upload end-to-end verification: external Supabase session unavailable; browser component check is not a signed-in farmer flow.
- [ ] Verify 10M-user capacity: requires production capacity information and authorized load testing.

## Retained limitations
- Existing crop-growth history/analysis reads remain legacy; new shared capture returns the decision in its dialog, not a replacement legacy analysis record. Video capture is retired from crop diagnostics; historical video records remain.
- NDVI layout and toast overhaul were not part of this camera approval.

# Market product separation
- [x] Separate agricultural produce and livestock using verified source commodity codes, without DB changes.
- [x] Replace clipped filter rails with aligned, complete selectors; paginate all available price results.
- [x] Run market regressions (11 passed), live produce/livestock probes, and isolated component checks at 394×732 and 1280×1800.
- [ ] Signed-in market-page end-to-end verification: external unmanaged Supabase session is unavailable; isolated UI/live public-data checks do not verify the farmer session.

# Land and market timeout repair
- [x] Replace repeated offset scans with cursor paging and shared market catalog caching; deployed and live selectors return all 180 produce items and 9 livestock items.
- [x] Recover transient land read timeouts without retrying writes or weakening ownership checks; bounded recovery regressions pass.
- [x] Run targeted regressions (16 passed), function type checks, preview build, and live market requests (200); unauthenticated lands remain 401.
- [ ] Signed-in land-read verification: external unmanaged farmer session is unavailable.
- [ ] Further cold-catalog optimization: complete historical scans still take 21–36 seconds; eliminating them requires an approved database catalog/aggregation change, outside the no-DB-change scope.
