# Project AGENTS.md — standing technical rules

## Farm analytics
- Analytics private reads use the guarded lands-api analytics action with verified farmer/tenant scope, authorized land/schedule IDs, paged records and independent section failures; why: browser grants and one failed evidence source must not erase the farm report.
- Recorded cash flow uses only financial transactions, grouped by currency and reporting date; keep estimates and actual harvest outcomes separate and expose incomplete coverage; why: missing evidence is not zero or accounting profit.

## Soil fetch configuration
- Block new soil requests only when the server explicitly reports missing source configuration or an unavailable queue; keep saved reports and navigation accessible. Why: retrying known setup failures cannot create a valid job, while unknown readiness may recover.
- Soil source versions must match the operator-verified engine configuration; never invent a fallback version. Why: queued jobs and cached evidence are version-bound.

## Edge-function type checking
- Edge-function tests live in tests/edge/ as `*_test.ts`, never in supabase/functions/_shared. Why: shared files count toward every function's deploy size, and `npm test` picks up `.test.ts`.
- The preview build runs `deno check` across the whole ai-agriculture-chat function graph. The graph must stay at ZERO type errors (`deno check index.ts` from `supabase/functions/ai-agriculture-chat` exits 0). Why: a single bad type import in one file cascades hundreds of TS2339/never errors and fails the platform build, even though deploys ignore type errors.
- When extending type contracts for DB/JSONB-populated values, add optional fields to the interface in the shared type file rather than scattering casts.

## Location names
- DB stores canonical English names + UUID FKs for state/district/taluka/village (trigger normalize_location_text_columns replaces UUIDs); UI localises only via src/lib/locationI18n.ts / useLocalizedPlace. Why: integrations need ASCII names; 6 lakh villages x 12 languages is too large to store.

## Land imagery
- Land-list crop presence, counts and current crop labels use active owner-scoped schedules, not retained land crop fields; query the latest active row per land with bounded concurrency. Why: stale crop text and capped global lists must not misclassify land.
- My Land cards render the saved parcel boundary/center as a satellite map and must never consume `lands.ndvi_thumbnail_url`; NDVI imagery is reserved for analysis views. Why: vegetation-index rasters are analytical evidence, not parcel-identification thumbnails.

## Shared crop camera
- Active crop-photo entry points use CropPhotoCapture and cropPhotoService, not legacy WebRTC or direct-storage uploaders; why: consistent capture, private signed uploads, and land-bound evidence.
- Photo queue work and policy caches are scoped to the active verified farmer/tenant session, with identity rechecked across asynchronous boundaries; why: logout or tenant switches must not consume another identity's media.

## Market prices
- Market cards and local controls use the Button surface/quiet/filter variants rather than accent-filled ghost states; why: tenant accent colors must not flood data cards or reduce price readability on hover.
- Market coordinates are resolved at runtime from DB location tables (villages → taluka/district centroids) by `market-price-intelligence/marketGeo.ts`; never hand-code market coordinates or corridor lists. "Major markets" are derived from data volume. Why: keeps the market feed region-agnostic and DB-driven.
- Market scope uses verified source commodity codes, not translated names, units, or category prefixes; all market consumers pass the same scope. Why: the source mixes animals and produce in Other, and even dairy shares the animal-code prefix.
- Market catalogs page through source rows and ranked feeds expose offset/total/hasMore; the UI uses complete selectors and incremental result loading. Why: neither the PostgREST cap nor visual truncation may hide available items.
- Market source reads use primary-key cursor paging and share a short-lived public catalog with an in-flight lock; never cache farmer records there. Why: repeated deep OFFSET scans overload the database while selectors need the same reference rows.
- Transient database read retries are bounded and rebuild the query; never apply them to writes. Why: recover intermittent timeouts without duplicating mutations.

## Schedule review isolation
- The active schedule summary is rendered into the page header through a presentation-only portal; why: reuse the loaded owner-scoped schedule without duplicate reads or competing header state.
- Schedule Graphical view groups by saved stage UUID/key and reads windows/order from generation_params.variety_profile.stages; reuse FarmerTaskTimeline actions and never infer phenology from date percentages. Why: presentation must preserve DB-backed stages, repeated picking and task safety.
- Read review drafts through the owner-checked schedules-api read route, independently of the generation function; why: unfinished generation releases must not break schedule-page loading.
- Structurally unsound stage graphs (missing graph, identity/method/cycle conflict, no biological harvest stage or harvest task) persist only in the server-only review-draft ledger, never crop_schedules or schedule_tasks; why: drafts must not mutate land state or enter executable schedule workflows.
- A missing, stale, expired or unreadable crop release approval, and missing variety/seed-rate/picking-interval evidence, produce a PROVISIONAL schedule (generation_params.scientific_release), never a review draft and never an outage; why: the registry is empty by design, so default-deny on it blocked every crop. Unverified quantities, maturity and harvest dates stay withheld, and each input action is authorized only by its own decision_rules evidence.
- Approvals are written only through public.yieldshield_record_crop_release (service role, audited); never insert into the registry directly and never seed an approval.
- Scouting-card treatment safety is structural (generator/monitoring-safety.ts); never add keyword or language-specific text filters.
- Repeated-picking stages retain separate DB-backed phases; never truncate them at first maturity or merge them into one harvest task, because maturity does not certify the last picking date.

## Session verification
- Private auth-service requests fail locally without a session token; automatic profile-location fallbacks skip signed-out requests and discard results after token changes. Why: onboarding must not generate expected private-route 401s or reuse another session's address.
- Session lookups retry transient DB read errors and return 503 server_unavailable; session_required (401) only for a missing, expired or inactive session. Why: clients log out on session_required, so a cold-start DB blip must not sign farmers out.
- Farmer-only requests follow one workspace rule (src/lib/farmerScopedFetch.ts; landsApi for lands-api): refuse new ones outside Farmer, cancel pending reads on switch or sign-out, let sent saves finish; add any new farmer-only function or action there. Why: a late refusal surfaces as a sign-in crash.
- PIN forms opt into success:false envelopes only for verified credential refusals and lockouts; preserve legacy HTTP statuses, all security checks and actual server errors. Why: expected form outcomes must not trigger runtime-crash reporting or grant a session.

## Chat response contracts
- Preserve nonempty handled knowledge-provider replies independently of treatment actions or text length; empty decisions use DB clarification rescue then diagnostic escalation, not HTTP 500. Why: short crop-master facts are valid information, while missing evidence must never become invented advice.

## Device permissions
- The permission-intro record lives in src/services/permissionLedger.ts (Capacitor Preferences mirrored to localStorage, per device, kept on logout); route decisions go through shouldShowPermissionIntro, which also skips when the OS already reports every permission answered. Why: WebView storage can be evicted and the OS, not the app, owns permission state.
- Automatic location reads (app start, screen load) pass `allowPrompt: false` to LocationService.getCurrentLocation; only a farmer's tap may raise a system prompt. Why: Android re-shows the dialog on every launch after one refusal.

## Community
- Community text is written only by the `community-moderate` edge function and read only through `community_*` database functions; never add a direct table write or trust x-farmer-id. Why: the feed is shared by all tenants, so moderation and identity cannot be left to the browser.
- A translation is stored on the row once per language (`community_store_translation`); never translate a list item from text sent by the client. Why: one AI call serves every later reader, and the function cannot be used as a free translator.
