// REFERENCE PHOTOS ON SIGN CARDS
//
// Puts one approved teaching photo on each sign card, so the farmer can compare it with the field.
// The photo never decides: it is added after the graph has chosen the cards, and it changes no option.
//
// A photo is used only when it is tied to the SAME SIGN and the SAME CROP as the card. A photo that is
// tied only to a cause is not used here: it may show another sign of that cause.

import { stagesEquivalent } from './stage-family-shim.ts';

export interface ReferencePhoto {
  url: string;
  caption: string | null;
  credit: string;
  licence: string | null;
  licence_url: string | null;
  source_page_url: string | null;
}

interface PhotoContext {
  supabase: any;
  cropCode: string | null | undefined;
  growthStage: string | null | undefined;
  language: string;
  traceId?: string;
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** The sign a card stands for, or '' for a card that is not a sign. */
const signOf = (o: any) => (o && typeof o === 'object' ? norm(o.observation_code || o.observation_key) : '');

/** True when the photo has no stage list, when the land stage is not known, or when the stage is on the list. */
function photoFitsStage(stages: unknown, stage: string, crop: string): boolean {
  if (!stage || !Array.isArray(stages) || stages.length === 0) return true;
  return stages.some((s) => norm(s) === stage || stagesEquivalent(norm(s), stage, crop));
}

/** Adds `reference_photo` to the cards that have one. Never throws; returns how many were added. */
export async function attachReferencePhotos(options: any[] | null | undefined, ctx: PhotoContext): Promise<number> {
  const crop = norm(ctx.cropCode);
  const signs = Array.from(new Set((options ?? []).map(signOf).filter(Boolean)));
  if (!crop || signs.length === 0) return 0;

  try {
    // This client skips row security, so the "ready for farmers" rule is asked for here.
    const { data: rows, error } = await ctx.supabase
      .from('symptom_reference_photo')
      .select('id, observation_code, growth_stages, storage_bucket, storage_path, credit_text, attribution_text, licence_code, licence_url, source_page_url, priority, photo_code')
      .eq('crop_code', crop)
      .eq('is_farmer_servable', true)
      .in('observation_code', signs);
    if (error) throw new Error(error.message);

    const stage = norm(ctx.growthStage);
    const best = new Map<string, any>();
    const ordered = [...(rows ?? [])].sort((a: any, b: any) =>
      (a.priority - b.priority) || String(a.photo_code).localeCompare(String(b.photo_code)));
    for (const r of ordered) {
      const k = norm(r.observation_code);
      if (!best.has(k) && photoFitsStage(r.growth_stages, stage, crop)) best.set(k, r);
    }
    if (best.size === 0) return 0;

    // A caption is shown only in the farmer's own language; the card already has the sign text.
    const { data: captions } = await ctx.supabase
      .from('symptom_reference_photo_translations')
      .select('photo_id, caption')
      .eq('language_code', norm(ctx.language))
      .in('photo_id', Array.from(best.values()).map((r) => r.id));
    const captionOf = new Map<string, string>((captions ?? []).map((c: any) => [String(c.photo_id), String(c.caption)]));

    let added = 0;
    for (const o of options ?? []) {
      const r = best.get(signOf(o));
      if (!r) continue;
      const url = ctx.supabase.storage.from(r.storage_bucket).getPublicUrl(r.storage_path)?.data?.publicUrl;
      if (!url) continue;
      o.reference_photo = {
        url,
        caption: captionOf.get(String(r.id)) ?? null,
        credit: r.attribution_text || r.credit_text || '',
        licence: r.licence_code ?? null,
        licence_url: r.licence_url ?? null,
        source_page_url: r.source_page_url ?? null,
      } satisfies ReferencePhoto;
      added++;
    }
    console.log(`[REFERENCE_PHOTO] trace=${ctx.traceId ?? 'n/a'} crop=${crop} stage=${stage || '?'} signs=${signs.length} added=${added}`);
    return added;
  } catch (err) {
    console.warn(`[REFERENCE_PHOTO] trace=${ctx.traceId ?? 'n/a'} skipped: ${(err as Error).message}`);
    return 0;
  }
}
