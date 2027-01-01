// REFERENCE PHOTO IMPORT
//
// Copies the file of each APPROVED web photo into the storage bucket and records its path. From then on
// the sign card can show it. Photos that are not approved are never fetched.
//
// Who can call it: only the service role (the owner). It reads and writes symptom_reference_photo only.
// Safe to call again: a photo that already has its file is skipped.
//
// Body (optional): { "limit": 5, "dry_run": true }

import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { corsHeaders } from "../_shared/cors.ts";
import { isServiceRoleBearer } from "../_shared/sessionVerify.ts";

const MAX_PER_CALL = 10;
const MAX_BYTES = 5 * 1024 * 1024;
const CARD_WIDTH_PX = 960; // a size Wikimedia serves ready-made; enough for a phone, light on mobile data
const PAUSE_MS = 2000;     // one file at a time, as Wikimedia asks
const EXTENSION: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** Commons makes a smaller copy when asked for a width; never ask for more than the original has. */
export function downloadUrl(sourceUrl: string, originalWidth: number | null): string {
  const u = new URL(sourceUrl);
  if (u.protocol !== "https:") throw new Error("source_image_url is not https");
  if (u.pathname.includes("/Special:FilePath/") && (originalWidth ?? 0) > CARD_WIDTH_PX) {
    u.searchParams.set("width", String(CARD_WIDTH_PX));
  }
  return u.toString();
}

export async function handle(req: Request, supabase: any, fetchFile: typeof fetch = fetch, pauseMs = PAUSE_MS): Promise<Response> {
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const limit = Math.min(Math.max(Number(body?.limit) || MAX_PER_CALL, 1), MAX_PER_CALL);

  const { data: rows, error } = await supabase
    .from("symptom_reference_photo")
    .select("id, photo_code, crop_code, storage_bucket, source_image_url, image_width_px")
    .eq("is_active", true)
    .eq("expert_approved", true)
    .eq("review_status", "APPROVED")
    .in("permission_status", ["GRANTED", "OWN_PHOTO", "OPEN_LICENCE"])
    .is("storage_path", null)
    .not("source_image_url", "is", null)
    .order("photo_code")
    .limit(limit);
  if (error) return reply({ error: error.message }, 500);
  if (body?.dry_run === true) return reply({ dry_run: true, would_copy: (rows ?? []).map((r: any) => r.photo_code) });

  const copied: string[] = [];
  const failed: Array<{ photo_code: string; reason: string }> = [];
  let stopped: string | null = null;

  for (const [i, r] of (rows ?? []).entries()) {
    if (i > 0) await new Promise((done) => setTimeout(done, pauseMs));
    try {
      const res = await fetchFile(downloadUrl(r.source_image_url, r.image_width_px), {
        headers: { "User-Agent": "ReferencePhotoImport/1.0 (crop advisory; copies approved openly licensed photos)" },
      });
      if (res.status === 429) {
        await res.body?.cancel();
        stopped = "The photo site asked us to slow down. Call again later.";
        break;
      }
      if (!res.ok) throw new Error(`download answered ${res.status}`);
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      const ext = EXTENSION[type];
      if (!ext) throw new Error(`not a photo file (${type || "no type"})`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new Error(`file size ${bytes.length} bytes is not accepted`);

      const path = `${r.crop_code}/${r.photo_code}.${ext}`;
      const up = await supabase.storage.from(r.storage_bucket).upload(path, bytes, { contentType: type, upsert: true });
      if (up.error) throw new Error(`upload: ${up.error.message}`);
      // The path is written only if the photo is still approved.
      const saved = await supabase.from("symptom_reference_photo")
        .update({ storage_path: path, updated_at: new Date().toISOString() })
        .eq("id", r.id).eq("expert_approved", true).select("id");
      if (saved.error) throw new Error(`save path: ${saved.error.message}`);
      if (!saved.data?.length) throw new Error("approval was taken back while copying");
      copied.push(r.photo_code);
    } catch (e) {
      failed.push({ photo_code: r.photo_code, reason: (e as Error).message });
    }
  }
  console.log(`[REFERENCE_PHOTO_IMPORT] copied=${copied.length} failed=${failed.length} stopped=${!!stopped}`);
  return reply({ copied, failed, stopped });
}

if (import.meta.main) {
  Deno.serve((req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (!isServiceRoleBearer(req)) return reply({ error: "Only the service role can call this." }, 401);
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    return handle(req, supabase);
  });
}
