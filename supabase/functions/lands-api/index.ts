// CHANGE LOG
// 2026-12-28 — action=crop-block also takes PUT: the area of a crop block that has no crop now can be corrected.
// 2026-12-26 — action=crop-block: a plot's area use, and saving a crop block (a part of the plot under its own crop).
// 2026-12-23 — action=irrigation-setup: read and save the farmer's own irrigation equipment for a land
//   (land_irrigation_setup) and return the litres an hour that equipment delivers.
// 2026-12-12 — Single-land GET also returns `phenology`: the land's stage row from the stage authority
//   (resolve_crop_phenology_for_land), read here because the database does not let the farmer app call it.
// 2026-11-11 12:50 UTC — Retry transient owned-land reads once with a fresh query; retain all identity filters.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { handleSoil } from './soil.ts';
import { handleAnalytics } from './analytics.ts';
import { handleIrrigationSetup } from './irrigationSetup.ts';
import { handleCropBlock } from './cropBlock.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { guardTenantAccess } from '../_shared/tenantAccessGuard.ts';
import { retryDatabaseRead } from '../_shared/readResilience.ts';
import { resolveAdminArea } from './adminArea.ts';
import { nearbyCrops } from './nearbyCrops.ts';

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 5 SECURITY GUARD: JWT + tenant + farmer-spoof check (one call)
    //   - Validates Bearer token via getUser()
    //   - Asserts x-tenant-id / x-farmer-id are valid UUIDs
    //   - Verifies farmer.tenant_id === x-tenant-id
    //   - Verifies jwt.sub === x-farmer-id (service-role bypass for cron)
    // ═══════════════════════════════════════════════════════════════════════════
    const guard = await guardTenantAccess(req);
    if (guard instanceof Response) return guard;

    const { tenantId, farmerId, sessionToken, supabase } = guard;

    if (new URL(req.url).searchParams.get('action') === 'analytics') return await handleAnalytics(req, guard);
    if (new URL(req.url).searchParams.get('action') === 'soil') return await handleSoil(req, guard);
    if (new URL(req.url).searchParams.get('action') === 'irrigation-setup') return await handleIrrigationSetup(req, guard);
    if (new URL(req.url).searchParams.get('action') === 'crop-block') return await handleCropBlock(req, guard);

    // Postgres statement/lock timeouts (57014 / 55P03) must NOT surface as a
    // generic 400 — the client treats that as a hard failure and blanks the
    // screen. Return 503 with a retryable, human-readable message instead.
    const isTimeoutError = (err: any) =>
      err?.code === '57014' ||
      err?.code === '55P03' ||
      /statement timeout|lock timeout|canceling statement/i.test(err?.message || '');

    const dbErrorResponse = (err: any, fallbackStatus = 400) =>
      isTimeoutError(err)
        ? new Response(
            JSON.stringify({
              error: 'The server took too long to respond. Please try again.',
              code: 'DB_TIMEOUT',
              retryable: true,
            }),
            { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        : new Response(
            JSON.stringify({ error: err?.message || 'Request failed', details: err?.details, hint: err?.hint }),
            { status: fallbackStatus, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );


    // Parse request URL - extract only the path after '/lands-api'
    const url = new URL(req.url);
    const pathAfterFunction = url.pathname.split('/lands-api')[1] || '';
    const cleanPath = pathAfterFunction.startsWith('/') ? pathAfterFunction.slice(1) : pathAfterFunction;
    
    // Get land ID if present (e.g., /lands-api/{id})
    const landId = cleanPath && !cleanPath.includes('/') ? cleanPath : null;

    // Set session variables for RLS
    const { error: sessionError } = await supabase.rpc('set_app_session', {
      p_tenant_id: tenantId,
      p_farmer_id: farmerId,
      p_session_token: sessionToken
    });

    if (sessionError) {
      console.error('Failed to set session:', sessionError);
      // Continue without RLS session - edge functions use service role key
      // This allows the API to work even if the RPC function doesn't exist
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ACTION: satellite  (GET /lands-api?action=satellite&land_id=...)
    // 2026-10-10: the field-from-the-sky screen read satellite tables directly
    // from the browser; the anon role is refused by their row rules (42501), so
    // the screen always showed "Could not load satellite data". Same rows, read
    // here with the service role, ONLY for a land owned by the verified farmer.
    // ═══════════════════════════════════════════════════════════════════════════
    if (req.method === 'GET' && url.searchParams.get('action') === 'satellite') {
      const satLandId = url.searchParams.get('land_id') || '';
      const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      if (!/^[0-9a-f-]{36}$/i.test(satLandId)) return json({ error: 'land_id required', code: 'BAD_LAND_ID' }, 400);
      const { data: owned, error: ownErr } = await supabase.from('lands').select('id').eq('id', satLandId)
        .eq('tenant_id', tenantId).eq('farmer_id', farmerId).maybeSingle();
      if (ownErr) return dbErrorResponse(ownErr, 500);
      if (!owned) return json({ error: 'Land not found', code: 'LAND_NOT_FOUND' }, 404);
      const cutoff = new Date(Date.now() - 90 * 86400000);
      const cutoffDay = cutoff.toISOString().slice(0, 10);
      const DC = 'land_id,tenant_id,acquisition_date,acquisition_time,scene_id,ndvi_value,savi_value,ndre_value,ndmi_value,uniformity_cv,quality_score,confidence_level,cloud_cover,observation_source,effective_pixel_count,coverage_weighted_purity,boundary_contamination_fraction,ndvi_spatial_se,evidence_confidence,measurement_status,spatial_stat_method,age_days,is_fresh';
      const base = (t: string, cols: string) => supabase.from(t).select(cols).eq('land_id', satLandId).eq('tenant_id', tenantId);
      const [dec, logs, intel, radar, sched, canopy, surface] = await Promise.all([
        base('v_ndvi_decision_grade', DC).gte('acquisition_date', cutoffDay).order('acquisition_date', { ascending: false }).limit(60),
        base('ndvi_processing_logs', 'id,land_id,processing_step,step_status,completed_at,created_at,error_message,metadata').gte('created_at', cutoff.toISOString()).order('created_at', { ascending: false }).limit(30),
        base('ndvi_intelligence', 'acquisition_date, observed_or_predicted, observed_ndvi, context_ndvi_median, parcel_context_robust_z, parcel_context_delta, evidence_json, estimated_ndvi_low, estimated_ndvi_high, intelligence_status').order('acquisition_date', { ascending: false }).limit(40),
        base('ndvi_data', 'acquisition_date, rvi_value, cross_ratio_db').eq('observation_source', 'sentinel-1').not('rvi_value', 'is', null).order('acquisition_date', { ascending: false }).limit(8),
        base('crop_schedules', 'sowing_date, transplant_date, cultivation_method, crop_name').eq('is_active', true).order('created_at', { ascending: false }).limit(1),
        base('satellite_water_layers', '*').eq('layer_code', 'canopy_moisture_signal').eq('status', 'observed').order('acquisition_date', { ascending: false }).limit(12),
        base('satellite_water_layers', '*').eq('layer_code', 'surface_water_trace').eq('status', 'observed').order('acquisition_date', { ascending: false }).limit(12),
      ]);
      if (dec.error) return dbErrorResponse(dec.error, 500);
      let decisionRows: any[] = dec.data || [];
      if (!decisionRows.length) {
        const older = await base('v_ndvi_decision_grade', DC).order('acquisition_date', { ascending: false }).limit(1);
        if (older.error) return dbErrorResponse(older.error, 500);
        decisionRows = older.data || [];
      }
      const sceneIds = decisionRows.map((r) => r.scene_id).filter(Boolean);
      let assets: any[] = [];
      if (sceneIds.length) {
        const a = await base('ndvi_data', 'land_id,tenant_id,date,scene_id,image_url,metadata,evi_value,ndwi_value,min_ndvi,max_ndvi,mean_ndvi,median_ndvi,ndvi_std,ndvi_spatial_min,ndvi_spatial_max,ndvi_spatial_median,ndvi_spatial_std,ndvi_p10,ndvi_p90,valid_pixels,total_pixels,satellite_source,collection_id,processing_level,spatial_resolution,tile_id,created_at,updated_at,computed_at,soil_moisture').in('scene_id', sceneIds);
        if (a.error) return dbErrorResponse(a.error, 500);
        assets = a.data || [];
      }
      for (const r of [logs, intel, radar, sched, canopy, surface]) if (r.error) console.warn('[lands-api satellite] partial read failed', r.error.message);
      return json({
        decision: decisionRows, assets, logs: logs.data || [], intel: intel.data || [], radar: radar.data || [],
        schedule: (sched.data || [])[0] ?? null, canopy: canopy.data || [], surface: surface.data || [],
      });
    }

    // ACTION: sign-satellite (POST /lands-api?action=sign-satellite) — signs
    // field pictures of an owned land; path must be {tenant}/{land}/...
    if (req.method === 'POST' && url.searchParams.get('action') === 'sign-satellite') {
      const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const { paths } = await req.json().catch(() => ({ paths: [] }));
      const list: string[] = Array.isArray(paths) ? paths.slice(0, 40).map((p: unknown) => String(p).replace(/^\/+/, '')) : [];
      const landIds = [...new Set(list.map((p) => p.split('/')[1]).filter(Boolean))];
      const { data: ownedLands } = landIds.length
        ? await supabase.from('lands').select('id').in('id', landIds).eq('tenant_id', tenantId).eq('farmer_id', farmerId)
        : { data: [] as any[] };
      const ok = new Set((ownedLands || []).map((l: any) => l.id));
      const out: Record<string, string> = {};
      await Promise.all(list.map(async (p) => {
        const seg = p.split('/');
        if (seg.length < 3 || seg[0] !== tenantId || !ok.has(seg[1])) return;
        const { data } = await supabase.storage.from('ndvi-thumbnails').createSignedUrl(p, 3600);
        if (data?.signedUrl) out[p] = data.signedUrl;
      }));
      return json({ urls: out });
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ACTION: infer-context  (POST /lands-api?action=infer-context)
    // Returns AI-derived suggestions for a new land based on its centroid:
    //   • reverse-geocoded village/taluka/district/state (+ matched IDs)
    //   • elevation in meters
    //   • mode of soil_type / water_source / irrigation_type / current_crop
    //     among neighbour lands within 5km for THIS tenant
    // No new edge function — runs inside the existing lands-api function.
    // ═══════════════════════════════════════════════════════════════════════════
    if (req.method === 'POST' && url.searchParams.get('action') === 'infer-context') {
      try {
        const { centroid, language = 'en' } = await req.json();
        if (!centroid?.lat || !centroid?.lng) {
          return new Response(
            JSON.stringify({ error: 'centroid {lat,lng} is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const GOOGLE_KEY = Deno.env.get('GOOGLE_MAPS_API_KEY') ?? '';
        const fields: Record<string, any> = {};
        const confidence: Record<string, number> = {};
        const sources: Record<string, string> = {};

        // 1) Reverse geocode (Google) — vernacular language hint included
        if (GOOGLE_KEY) {
          try {
            // English names: they are matched against our English master tables. The farmer sees the
            // master's names, so his language does not change what is matched.
            const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${centroid.lat},${centroid.lng}&language=en&key=${GOOGLE_KEY}`;
            const geoRes = await fetch(geoUrl);
            const geo = await geoRes.json();
            const result = geo?.results?.[0];
            if (result?.address_components) {
              const get = (type: string) =>
                result.address_components.find((c: any) => c.types.includes(type))?.long_name || null;
              const getShort = (type: string) =>
                result.address_components.find((c: any) => c.types.includes(type))?.short_name || null;
              fields.country = get('country') || 'India';
              fields.country_code = getShort('country') || 'IN';

              fields.location_context = {
                formatted_address: result.formatted_address,
                place_id: result.place_id,
                address_components: result.address_components,
                language: 'en',
                farmer_language: language,
              };
              confidence.location = 0.9;
              confidence.country = 0.99;
              sources.location = 'google_reverse_geocode';
              sources.country = 'google_reverse_geocode';

              // ──────────────────────────────────────────────────────────────
              // CANONICAL-DB-FIRST admin-level classifier.
              // Google may return "<District> Division" at level_2 or shift
              // district→level_3 / taluka→level_4. We resolve each label
              // against our own states/districts/talukas tables and place
              // each value into the correct slot regardless of source level.
              // ──────────────────────────────────────────────────────────────

              // Strip noisy admin suffixes ("Division", "Tehsil", "Taluka", "District")
              const clean = (raw: string | null): string | null => {
                if (!raw) return null;
                return raw
                  .replace(/\b(division|tehsil|taluka|taluk|mandal|district|zilla|sub[- ]?division)\b/gi, '')
                  .replace(/\s+/g, ' ')
                  .trim();
              };

              // A revenue division ("Pune Division") is above the district: it must never be read as one.
              const notDivision = (raw: string | null) => (raw && /\bdivision\b/i.test(raw) ? null : raw);
              // Candidate pool from Google, ordered by likelihood per slot
              const cand = {
                l1: clean(get('administrative_area_level_1')),
                l2: clean(notDivision(get('administrative_area_level_2'))),
                l3: clean(notDivision(get('administrative_area_level_3'))),
                l4: clean(get('administrative_area_level_4')),
                locality: clean(get('locality')),
                sublocality: clean(get('sublocality') || get('sublocality_level_1')),
              };

              // FIRST: the land's own point against our village master (see adminArea.ts).
              const area = await resolveAdminArea(supabase, centroid.lat, centroid.lng,
                [cand.locality, cand.sublocality, cand.l4].filter(Boolean) as string[]).catch(() => null);
              if (area) {
                fields.state = area.state.name; fields.state_id = area.state.id;
                fields.district = area.district.name; fields.district_id = area.district.id;
                fields.taluka = area.taluka.name; fields.taluka_id = area.taluka.id;
                fields.village = area.village.name; fields.village_id = area.village.id;
                Object.assign(confidence, area.confidence);
                for (const k of ['state', 'district', 'taluka', 'village']) sources[k] = 'village_master_point';
                fields.location_context.village_master = { village_by: area.village_by, distance_m: area.distance_m };
              } else {

              // Lookup helpers — exact ilike, optionally scoped to a parent.
              const lookup = async (
                table: string,
                name: string,
                parentField?: string,
                parentId?: string,
              ): Promise<{ id: string; name: string } | null> => {
                if (!name) return null;
                try {
                  let q = supabase.from(table).select('id, name').eq('is_active', true).limit(1);
                  if (parentField && parentId) q = q.eq(parentField, parentId);
                  const { data: exact } = await q.ilike('name', name).maybeSingle();
                  if (exact?.id) return exact as any;
                  let q2 = supabase.from(table).select('id, name').eq('is_active', true).limit(1);
                  if (parentField && parentId) q2 = q2.eq(parentField, parentId);
                  const { data: fuzzy } = await q2.ilike('name', `%${name}%`).maybeSingle();
                  return (fuzzy as any) || null;
                } catch { return null; }
              };

              // 1) STATE — try l1 first, then l2 (some places put state at l2)
              let stateRow = await lookup('states', cand.l1 || '');
              if (!stateRow && cand.l2) stateRow = await lookup('states', cand.l2);
              if (stateRow) {
                fields.state = stateRow.name;
                fields.state_id = stateRow.id;
                confidence.state = 0.95;
                sources.state = 'google_reverse_geocode';
              } else if (cand.l1) {
                fields.state = cand.l1;
                confidence.state = 0.5;
                sources.state = 'google_reverse_geocode';
              }

              // 2) DISTRICT — try cleaned candidates against districts scoped by state.
              // "Pune Division" → cleaned "Pune" often IS the district name.
              const districtCandidates = Array.from(
                new Set([cand.l2, cand.l3, cand.l1].filter(Boolean) as string[]),
              );
              let districtRow: { id: string; name: string } | null = null;
              for (const c of districtCandidates) {
                if (stateRow?.id) {
                  districtRow = await lookup('districts', c, 'state_id', stateRow.id);
                  if (districtRow) break;
                }
              }
              if (districtRow) {
                fields.district = districtRow.name;
                fields.district_id = districtRow.id;
                confidence.district = 0.9;
                sources.district = 'google_reverse_geocode';
              } else if (cand.l2 || cand.l3) {
                fields.district = clean(cand.l2 || cand.l3) || undefined;
                confidence.district = 0.5;
                sources.district = 'google_reverse_geocode';
              }

              // 3) TALUKA — try l3, l4, locality WHERE district_id=...
              //    Skip any value already used as district.
              const used = new Set<string>();
              if (districtRow) used.add(districtRow.name.toLowerCase());
              const talukaCandidates = [cand.l3, cand.l4, cand.locality, cand.l2]
                .filter((c): c is string => !!c && !used.has(c.toLowerCase()));
              let talukaRow: { id: string; name: string } | null = null;
              for (const c of talukaCandidates) {
                if (districtRow?.id) {
                  talukaRow = await lookup('talukas', c, 'district_id', districtRow.id);
                  if (talukaRow) break;
                }
              }
              if (talukaRow) {
                fields.taluka = talukaRow.name;
                fields.taluka_id = talukaRow.id;
                confidence.taluka = 0.85;
                sources.taluka = 'google_reverse_geocode';
                used.add(talukaRow.name.toLowerCase());
              } else if (talukaCandidates[0]) {
                fields.taluka = talukaCandidates[0];
                confidence.taluka = 0.4;
                sources.taluka = 'google_reverse_geocode';
              }

              // 4) VILLAGE — locality / sublocality / l4
              const villageCandidates = [cand.locality, cand.sublocality, cand.l4]
                .filter((c): c is string => !!c && !used.has(c.toLowerCase()));
              let villageRow: { id: string; name: string } | null = null;
              for (const c of villageCandidates) {
                if (talukaRow?.id) {
                  villageRow = await lookup('villages', c, 'taluka_id', talukaRow.id);
                  if (villageRow) break;
                }
              }
              if (villageRow) {
                fields.village = villageRow.name;
                fields.village_id = villageRow.id;
                confidence.village = 0.8;
                sources.village = 'google_reverse_geocode';
              } else if (villageCandidates[0]) {
                fields.village = villageCandidates[0];
                confidence.village = 0.4;
                sources.village = 'google_reverse_geocode';
              }
              } // end: no village-master match, Google names used
            } else {
              // No geocode result — still default the country so the form has a value.
              fields.country = 'India';
              fields.country_code = 'IN';
              confidence.country = 0.5;
              sources.country = 'default';
            }
          } catch (err) {
            console.warn('[infer-context] reverse-geocode failed:', err);
          }

          // 2) Elevation
          try {
            const elevUrl = `https://maps.googleapis.com/maps/api/elevation/json?locations=${centroid.lat},${centroid.lng}&key=${GOOGLE_KEY}`;
            const elevRes = await fetch(elevUrl);
            const elev = await elevRes.json();
            const m = elev?.results?.[0]?.elevation;
            if (typeof m === 'number') {
              fields.elevation_meters = Math.round(m);
              confidence.elevation = 0.95;
              sources.elevation = 'google_elevation';
            }
          } catch (err) {
            console.warn('[infer-context] elevation failed:', err);
          }
        } else {
          console.warn('[infer-context] GOOGLE_MAPS_API_KEY missing — skipping geocode/elevation');
        }

        // Village master by point alone, when Google gave nothing usable (no key, no result, or failed).
        if (!fields.district_id) {
          const area = await resolveAdminArea(supabase, centroid.lat, centroid.lng).catch(() => null);
          if (area) {
            fields.state = area.state.name; fields.state_id = area.state.id;
            fields.district = area.district.name; fields.district_id = area.district.id;
            fields.taluka = area.taluka.name; fields.taluka_id = area.taluka.id;
            fields.village = area.village.name; fields.village_id = area.village.id;
            fields.country = fields.country || 'India'; fields.country_code = fields.country_code || 'IN';
            Object.assign(confidence, area.confidence);
            for (const k of ['state', 'district', 'taluka', 'village']) sources[k] = 'village_master_point';
          }
        }

        // 3) Neighbour summary via Postgres helper
        try {
          const { data: nbr, error: nbrErr } = await supabase.rpc('nearest_lands_summary', {
            p_lat: centroid.lat,
            p_lng: centroid.lng,
            p_radius_m: 5000,
            p_tenant_id: tenantId,
          });
          if (nbrErr) {
            console.warn('[infer-context] nearest_lands_summary error:', nbrErr.message);
          } else if (nbr && (nbr as any).neighbor_count > 0) {
            const n = nbr as any;
            // Confidence scales with how many neighbours agree.
            const c = Math.min(0.95, 0.5 + n.neighbor_count * 0.08);
            if (n.soil_type) {
              fields.soil_type = n.soil_type;
              confidence.soil_type = c;
              sources.soil_type = `neighbours(${n.neighbor_count})`;
            }
            if (n.water_source) {
              fields.water_source = n.water_source;
              confidence.water_source = c;
              sources.water_source = `neighbours(${n.neighbor_count})`;
            }
            if (n.irrigation_type) {
              fields.irrigation_type = n.irrigation_type;
              confidence.irrigation_type = c;
              sources.irrigation_type = `neighbours(${n.neighbor_count})`;
            }
            if (n.current_crop) {
              fields.current_crop = n.current_crop;
              if (n.current_crop_id) fields.current_crop_id = n.current_crop_id;
              confidence.current_crop = c;
              sources.current_crop = `neighbours(${n.neighbor_count})`;
            }
          }
        } catch (err) {
          console.warn('[infer-context] neighbour query failed:', err);
        }

        // 4) Crops reference (return list so client can render picker without re-fetch)
        let crops: any[] = [];
        try {
          const { data } = await supabase
            .from('crops')
            .select('id, value, label, label_local, label_hi, label_mr, duration_days, season, is_popular')
            .eq('is_active', true)
            .order('is_popular', { ascending: false })
            .order('display_order', { ascending: true })
            .limit(50);
          crops = data || [];
        } catch { /* non-fatal */ }

        // 5) Crops grown near this land (see nearbyCrops.ts). Empty when nothing is known nearby.
        let regional_crops: any[] = [];
        try {
          regional_crops = await nearbyCrops(supabase, tenantId, centroid.lat, centroid.lng);
        } catch (err) {
          console.warn('[infer-context] nearby crops failed:', err);
        }

        return new Response(
          JSON.stringify({ fields, confidence, sources, crops, regional_crops, success: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        console.error('[infer-context] fatal:', err);
        return new Response(
          JSON.stringify({ error: err?.message || 'infer-context failed' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Handle different HTTP methods
    switch (req.method) {
      case 'GET': {
        // Check if fetching a specific land by ID
        if (landId) {
          console.log('🔍 [LandsAPI] Fetching specific land with context:', { 
            landId, 
            tenantId, 
            farmerId,
            hasSessionToken: !!sessionToken
          });
          
          // Fetch specific land by ID with joined context data
          const { data: land, error } = await retryDatabaseRead(() => supabase
            .from('lands')
            .select('*')
            .eq('id', landId)
            .eq('tenant_id', tenantId)
            .eq('farmer_id', farmerId)
            .eq('is_active', true)
            .is('deleted_at', null)
            .single());
          
          if (error || !land) {
            console.error('❌ [LandsAPI] Land fetch error:', error);
            if (error) return dbErrorResponse(error);
            return new Response(
              JSON.stringify({ error: 'Land not found' }),
              { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
          
          // ✅ CRITICAL: Fetch soil_health data for this land
          const { data: soilHealth } = await supabase
            .from('soil_health')
            .select('nitrogen_kg_per_ha, phosphorus_kg_per_ha, potassium_kg_per_ha, ph_level, organic_carbon, soil_moisture_surface_percent, soil_moisture_rootzone_percent, test_date, confidence_level, source')
            .eq('land_id', landId)
            .order('test_date', { ascending: false })
            .limit(1)
            .maybeSingle();
          
          // ✅ CRITICAL: Fetch latest NDVI data for this land
          const { data: ndviRecords } = await supabase
            .from('ndvi_data')
            .select('ndvi_value, mean_ndvi, date, evi_value, ndwi_value')
            .eq('land_id', landId)
            // radar (Sentinel-1) rows carry no NDVI; left in, they become "the latest NDVI" and a false trend
            .not('ndvi_value', 'is', null)
            .order('date', { ascending: false })
            .limit(3);
          
          // Crop stage for the land card: the stage authority's own row (stage name, days, source,
          // evidence). Read server-side for this farmer's own land; a failure leaves it null.
          let phenology: Record<string, unknown> | null = null;
          try {
            const { data: phenRows, error: phenErr } = await supabase
              .rpc('resolve_crop_phenology_for_land', { p_land_id: landId });
            if (phenErr) {
              console.warn('⚠️ [LandsAPI] stage resolver failed:', phenErr.message);
            } else {
              phenology = Array.isArray(phenRows) ? (phenRows[0] ?? null) : null;
            }
          } catch (e) {
            console.warn('⚠️ [LandsAPI] stage resolver threw:', (e as Error)?.message);
          }

          // Build enriched land data with context
          const enrichedLand = {
            ...land,
            phenology,
            // ✅ SOIL DATA: Prefer soil_health table, fallback to inline fields
            soil_data: soilHealth ? {
              n: soilHealth.nitrogen_kg_per_ha ?? land.nitrogen_kg_per_ha,
              p: soilHealth.phosphorus_kg_per_ha ?? land.phosphorus_kg_per_ha,
              k: soilHealth.potassium_kg_per_ha ?? land.potassium_kg_per_ha,
              ph: soilHealth.ph_level ?? land.soil_ph,
              organic_carbon: soilHealth.organic_carbon ?? land.organic_carbon_percent,
              moisture: soilHealth.soil_moisture_surface_percent ?? soilHealth.soil_moisture_rootzone_percent,
              test_date: soilHealth.test_date ?? land.last_soil_test_date,
              confidence: soilHealth.confidence_level,
              source: soilHealth.source
            } : (land.nitrogen_kg_per_ha || land.soil_ph) ? {
              n: land.nitrogen_kg_per_ha,
              p: land.phosphorus_kg_per_ha,
              k: land.potassium_kg_per_ha,
              ph: land.soil_ph,
              organic_carbon: land.organic_carbon_percent,
              test_date: land.last_soil_test_date
            } : null,
            // ✅ NDVI DATA: From ndvi_data table or inline field
            ndvi_data: ndviRecords && ndviRecords.length > 0 ? {
              value: ndviRecords[0].ndvi_value ?? ndviRecords[0].mean_ndvi ?? land.last_ndvi_value,
              trend: ndviRecords.length > 1 
                ? (ndviRecords[0].ndvi_value || 0) - (ndviRecords[1].ndvi_value || 0) 
                : 0,
              timestamp: ndviRecords[0].date ?? land.last_ndvi_calculation,
              evi: ndviRecords[0].evi_value,
              ndwi: ndviRecords[0].ndwi_value
            } : land.last_ndvi_value ? {
              value: land.last_ndvi_value,
              timestamp: land.last_ndvi_calculation
            } : null,
            // ✅ LOCATION: Structured location data
            location: {
              state: land.state,
              district: land.district,
              taluka: land.taluka,
              village: land.village,
              latitude: land.center_lat,
              longitude: land.center_lon
            }
          };
          
          console.log('✅ [LandsAPI] Enriched land context:', {
            landId: enrichedLand.id,
            hasSoilData: !!enrichedLand.soil_data,
            hasNdviData: !!enrichedLand.ndvi_data,
            soilN: enrichedLand.soil_data?.n,
            ndviValue: enrichedLand.ndvi_data?.value
          });
          
          const data = enrichedLand;

          console.log('✅ [LandsAPI] Land fetched successfully:', {
            landId: data.id,
            landName: data.name
          });

          return new Response(
            JSON.stringify({ data, success: true }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } else {
          // PHASE 3B: Optional incremental delta sync via ?since=ISO8601
          const sinceParam = url.searchParams.get('since');
          console.log('📋 [LandsAPI] Listing lands', { sinceParam });

          const buildListQuery = () => {
          let listQuery = supabase
            .from('lands')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('farmer_id', farmerId)
            .eq('is_active', true)
            .is('deleted_at', null)
            .order('updated_at', { ascending: false });

          if (sinceParam) {
            listQuery = listQuery.gt('updated_at', sinceParam);
          }

          return listQuery;
          };
          const { data: lands, error } = await retryDatabaseRead(buildListQuery);

          if (error) {
            console.error('Error fetching lands:', error);
            return dbErrorResponse(error);
          }
          
          if (!lands || lands.length === 0) {
            return new Response(
              JSON.stringify({ data: [], success: true }),
              { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
          
          // Fetch soil and NDVI data for all lands in batch
          const landIds = lands.map(l => l.id);
          
          const { data: soilRecords } = await supabase
            .from('soil_health')
            .select('land_id, nitrogen_kg_per_ha, phosphorus_kg_per_ha, potassium_kg_per_ha, ph_level, organic_carbon, soil_moisture_surface_percent, soil_moisture_rootzone_percent, test_date')
            .in('land_id', landIds)
            .order('test_date', { ascending: false });
          
          const { data: ndviRecords } = await supabase
            .from('ndvi_data')
            .select('land_id, ndvi_value, mean_ndvi, date')
            .in('land_id', landIds)
            // radar (Sentinel-1) rows carry no NDVI; left in, they become "the latest NDVI" and a false trend
            .not('ndvi_value', 'is', null)
            .order('date', { ascending: false });
          
          // Group by land_id (take latest for each land)
          const soilByLand: Record<string, any> = {};
          const ndviByLand: Record<string, any[]> = {};
          
          soilRecords?.forEach(s => {
            if (!soilByLand[s.land_id]) soilByLand[s.land_id] = s;
          });
          
          ndviRecords?.forEach(n => {
            if (!ndviByLand[n.land_id]) ndviByLand[n.land_id] = [];
            if (ndviByLand[n.land_id].length < 3) ndviByLand[n.land_id].push(n);
          });
          
          // Enrich each land
          const enrichedLands = lands.map(land => {
            const soil = soilByLand[land.id];
            const ndviList = ndviByLand[land.id] || [];
            
            return {
              ...land,
              soil_data: soil ? {
                n: soil.nitrogen_kg_per_ha ?? land.nitrogen_kg_per_ha,
                p: soil.phosphorus_kg_per_ha ?? land.phosphorus_kg_per_ha,
                k: soil.potassium_kg_per_ha ?? land.potassium_kg_per_ha,
                ph: soil.ph_level ?? land.soil_ph,
                organic_carbon: soil.organic_carbon ?? land.organic_carbon_percent,
                moisture: soil.soil_moisture_surface_percent ?? soil.soil_moisture_rootzone_percent,
                test_date: soil.test_date ?? land.last_soil_test_date
              } : (land.nitrogen_kg_per_ha || land.soil_ph) ? {
                n: land.nitrogen_kg_per_ha,
                p: land.phosphorus_kg_per_ha,
                k: land.potassium_kg_per_ha,
                ph: land.soil_ph,
                organic_carbon: land.organic_carbon_percent,
                test_date: land.last_soil_test_date
              } : null,
              ndvi_data: ndviList.length > 0 ? {
                value: ndviList[0].ndvi_value ?? ndviList[0].mean_ndvi ?? land.last_ndvi_value,
                trend: ndviList.length > 1 
                  ? (ndviList[0].ndvi_value || 0) - (ndviList[1].ndvi_value || 0)
                  : 0,
                timestamp: ndviList[0].date ?? land.last_ndvi_calculation
              } : land.last_ndvi_value ? {
                value: land.last_ndvi_value,
                timestamp: land.last_ndvi_calculation
              } : null,
              location: {
                state: land.state,
                district: land.district,
                taluka: land.taluka,
                village: land.village,
                latitude: land.center_lat,
                longitude: land.center_lon
              }
            };
          });
          
          console.log(`✅ [LandsAPI] Enriched ${enrichedLands.length} lands with soil/NDVI data`);

          return new Response(
            JSON.stringify({ data: enrichedLands, success: true }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }

      case 'POST': {
        // Create new land
        const body = await req.json();
        
        console.log('📝 [LandsAPI] Creating land:', {
          name: body.name,
          area_acres: body.area_acres,
          hasBoundary: !!body.boundary_polygon_old,
          tenantId,
          farmerId
        });

        // Validate required fields
        if (!body.name || !body.name.trim()) {
          console.error('❌ [LandsAPI] Validation failed: Missing name');
          return new Response(
            JSON.stringify({ error: 'Land name is required', field: 'name' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (!body.area_acres || body.area_acres <= 0) {
          console.error('❌ [LandsAPI] Validation failed: Invalid area');
          return new Response(
            JSON.stringify({ error: 'Valid area is required', field: 'area_acres' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        
        // Auto-compute center_lat/center_lon from boundary polygon on create
        if (body.boundary_polygon_old && (!body.center_lat || !body.center_lon)) {
          const ring = body.boundary_polygon_old?.coordinates?.[0];
          if (ring && ring.length > 0) {
            body.center_lat = ring.reduce((s: number, c: number[]) => s + c[1], 0) / ring.length;
            body.center_lon = ring.reduce((s: number, c: number[]) => s + c[0], 0) / ring.length;
            console.log(`📍 [LandsAPI] Auto-computed centroid on create: ${body.center_lat}, ${body.center_lon}`);
          }
        }

        // Ensure tenant_id and farmer_id are set correctly (override any sent values)
        const landData = {
          ...body,
          tenant_id: tenantId,
          farmer_id: farmerId,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        // Remove any undefined values that could cause issues
        Object.keys(landData).forEach(key => {
          if (landData[key] === undefined || landData[key] === '') {
            delete landData[key];
          }
        });

        console.log('📝 [LandsAPI] Inserting land data with fields:', Object.keys(landData));

        const { data, error } = await supabase
          .from('lands')
          .insert([landData])
          .select()
          .single();

        if (error) {
          console.error('❌ [LandsAPI] Database error creating land:', {
            error: error.message,
            code: error.code,
            details: error.details,
            hint: error.hint
          });
          return dbErrorResponse(error);
        }

        console.log('✅ [LandsAPI] Land created successfully:', {
          id: data.id,
          name: data.name
        });

        return new Response(
          JSON.stringify({ data, success: true }),
          { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'PUT':
      case 'PATCH': {
        // Update existing land
        if (!landId) {
          return new Response(
            JSON.stringify({ error: 'Land ID is required for update' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const body = await req.json();

        // Auto-compute center_lat/center_lon from boundary polygon if missing
        if (body.boundary_polygon_old && (!body.center_lat || !body.center_lon)) {
          const ring = body.boundary_polygon_old?.coordinates?.[0];
          if (ring && ring.length > 0) {
            body.center_lat = ring.reduce((s: number, c: number[]) => s + c[1], 0) / ring.length;
            body.center_lon = ring.reduce((s: number, c: number[]) => s + c[0], 0) / ring.length;
            console.log(`📍 [LandsAPI] Auto-computed centroid: ${body.center_lat}, ${body.center_lon}`);
          }
        }
        
        // Remove fields that shouldn't be updated
        delete body.id;
        delete body.tenant_id;
        delete body.farmer_id;
        delete body.created_at;

        // ✅ CRITICAL: Sanitize date fields - convert empty strings to null
        const dateFields = [
          'cultivation_date', 'planting_date', 'harvest_date', 
          'last_harvest_date', 'last_sowing_date', 'expected_harvest_date',
          'last_soil_test_date', 'last_ndvi_calculation', 'gps_recorded_at'
        ];
        
        dateFields.forEach(field => {
          if (body[field] === '' || body[field] === undefined) {
            body[field] = null;
          }
        });

        // Remove undefined values
        Object.keys(body).forEach(key => {
          if (body[key] === undefined) {
            delete body[key];
          }
        });

        const updateData = {
          ...body,
          updated_at: new Date().toISOString()
        };

        const { data, error } = await supabase
          .from('lands')
          .update(updateData)
          .eq('id', landId)
          .eq('tenant_id', tenantId)
          .eq('farmer_id', farmerId)
          .is('deleted_at', null)
          .select()
          .single();

        if (error) {
          console.error('Error updating land:', error);
          return dbErrorResponse(error);
        }

        if (!data) {
          return new Response(
            JSON.stringify({ error: 'Land not found or access denied' }),
            { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        return new Response(
          JSON.stringify({ data, success: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'DELETE': {
        // Soft delete (update is_active and set deleted_at)
        if (!landId) {
          return new Response(
            JSON.stringify({ error: 'Land ID is required for deletion' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const { data, error } = await supabase
          .from('lands')
          .update({
            is_active: false,
            deleted_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
          .eq('id', landId)
          .eq('tenant_id', tenantId)
          .eq('farmer_id', farmerId)
          .is('deleted_at', null)
          .select()
          .single();

        if (error) {
          console.error('Error deleting land:', error);
          return dbErrorResponse(error);
        }

        if (!data) {
          return new Response(
            JSON.stringify({ error: 'Land not found or already deleted' }),
            { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        return new Response(
          JSON.stringify({ data, success: true, message: 'Land deleted successfully' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      default:
        return new Response(
          JSON.stringify({ error: `Method ${req.method} not allowed` }),
          { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Request failed',
        details: 'An unexpected error occurred while processing the request' 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});