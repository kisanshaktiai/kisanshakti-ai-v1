/**
 * ═══════════════════════════════════════════════════════════════════════════
 * AI REGISTRY CLIENT — DB-SSOT for AI model choice
 * ───────────────────────────────────────────────────────────────────────────
 * CHANGE LOG (newest first)
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__db-ssot__ai-registry-client.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { createClient } from "npm:@supabase/supabase-js@2.57.2";

let client: ReturnType<typeof createClient> | null = null;

export function aiRegistryClient(): ReturnType<typeof createClient> | null {
  if (client) return client;
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return null;
  client = createClient(supabaseUrl, serviceKey);
  return client;
}
