# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/photo/photo-routes.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-11-23 09:27 UTC — Report the legacy land-required General Scan database contract as unavailable, not a generic registration crash.
 * 2026-11-22 — General Scan (land-less identification). body.scan_scope =
 *   'general' on 'photo_begin_upload' / 'diagnose_photo' routes to
 *   beginGeneralUpload / diagnoseGeneral: identity from the guarded
 *   farmer/tenant (no land), storage path <tenant>/<farmer>/_general/...,
 *   upload_type 'general', engine general-scan.ts. Requests without
 *   scan_scope (or 'land') take the unchanged land handlers below.
 * 2026-10-29 16:20 UTC — Bind photo land and related schedule/task/session to verified tenant/farmer.
 * 2026-09-23 — 'photo_capture_policy' returns the configured image policy so
 *   the app resizes/encodes with server config, not numbers baked into code.
 * 2026-09-23 — NEW. 'photo_begin_upload' registers the photo as evidence and
 *   returns a signed upload URL for the private crop-growth-media bucket;
 *   'diagnose_photo' runs the perception engine. Both run after index.ts's
 *   guardTenantAccess (verified identity) and use its service-role client:
 *   the client never writes storage or evidence tables itself.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 216, above: `function generalIdentityOk(ctx: PhotoRouteContext): boolean {`

```text
// ── General Scan (land-less) ────────────────────────────────────────────────
// Identity is the guarded farmer/tenant itself; there is no land, schedule,
// task or chat session to bind. The photo evidence triggers re-check that the
// farmer belongs to the tenant (migration 20261122140000).
```

### Line 1, above: `import { runPhotoDiagnosis } from './perception-engine.ts';`

```text
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PHOTO ROUTES — body.action handlers for the central capture tool
 *
 * REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
 * PATH: supabase/functions/ai-agriculture-chat/photo/photo-routes.ts
 *
 * CHANGE LOG (newest first, keep entries short)
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/photo__photo-routes.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
 */
```
