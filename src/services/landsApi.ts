import { dataIsolation } from './dataIsolationService';
import { useAccountStore } from '@/stores/accountStore';
import { useAuthStore } from '@/stores/authStore';
import { SUPABASE_CONFIG, getSupabaseFunctionUrl } from '@/config/supabase';

const LANDS_API_URL = getSupabaseFunctionUrl('lands-api');
const MAX_RETRIES = 2;
const RETRY_DELAY = 1000;

interface LandData {
  id?: string;
  // Identity & ownership
  name: string;
  ownership_type: string;
  area_acres: number;
  survey_number?: string;
  // Administrative location
  country?: string;
  country_code?: string;
  state?: string; state_id?: string;
  district?: string; district_id?: string;
  taluka?: string; taluka_id?: string;
  village?: string; village_id?: string;
  location_context?: any;
  // Land character
  land_type?: string;
  soil_type?: string;
  water_source?: string;
  irrigation_type?: string;
  irrigation_source?: string;
  // Crop cycle (current + previous) — REQUIRED for downstream pipelines
  current_crop?: string;
  current_crop_id?: string;
  /** Resolved crop stage (crop_stage_master id); returned by lands-api select('*'). */
  stage_uuid?: string | null;
  crop_stage?: string;
  planting_date?: string;
  cultivation_date?: string;
  last_sowing_date?: string;
  expected_harvest_date?: string;
  previous_crop?: string;
  previous_crop_id?: string;
  last_crop?: string;
  last_harvest_date?: string;
  // Geometry / GPS
  area_guntas?: number;
  area_sqft?: number;
  boundary_polygon_old?: any;
  center_point_old?: any;
  center_lat?: number;
  center_lon?: number;
  boundary_method?: string;
  gps_accuracy_meters?: number;
  gps_recorded_at?: string;
  elevation_meters?: number;
  slope_percentage?: number;
  // Misc
  notes?: string;
  land_documents?: any;
  marketplace_enabled?: boolean;
  is_active?: boolean;
  deleted_at?: string | null;
  created_at?: string;
  updated_at?: string;
  active_schedule_id?: string | null;
  /** Set on a crop block: the plot this land is a part of. A plot (a land with its own boundary) has none. */
  parent_land_id?: string | null;
  /** How a crop block's area was obtained (share_entered / map_marked); a plot has none. */
  area_basis?: string | null;
}

/** The lands row of a crop block, as lands-api returns it. */
export type CropBlockLand = LandData;
/** A part of a plot that already exists as a crop block. */
export interface CropBlockInfo {
  id: string; name: string; area_acres: number; area_guntas: number | null;
  area_basis: string | null; has_crop: boolean; crop_name: string | null;
}
/** How a plot's area is used: what its blocks hold and what is free for a new crop. */
export interface PlotUseState {
  plot: { id: string; name: string | null; area_acres: number; area_guntas: number | null };
  use: { plot_area_acres: number; whole_land_crop: boolean; used_acres: number; free_acres: number };
  blocks: CropBlockInfo[];
}


class LandsApiService {
  /**
   * Build the auth header set for an edge-function call.
   *
   * The farmer app uses CUSTOM auth via `x-farmer-id` / `x-tenant-id` headers
   * (validated against the `farmers` table inside `tenantAccessGuard.ts`).
   * The edge guard treats requests bearing the project's anon key as
   * "custom-auth" and skips JWT validation. So we send:
   *   - Authorization: Bearer <ANON_KEY>      → satisfies guard
   *   - apikey:        <ANON_KEY>             → satisfies Supabase router
   *   - x-tenant-id, x-farmer-id, x-session-token → set by dataIsolation
   *
   * We deliberately do NOT call `supabase.auth.getSession()` here — that path
   * was the source of a TypeError after a previous refactor and gave us no
   * benefit (the guard ignores session JWTs from this app).
   *
   * Mirrors `schedulesApi.getHeaders()` exactly so behaviour is identical.
   */
  private async getHeaders(): Promise<HeadersInit> {
    const maxAttempts = 5;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const { account, workspaceSwitching } = useAccountStore.getState();
      const role = account?.activeRole;
      if (workspaceSwitching || (role && role !== 'FARMER')) {
        throw new Error('Open the Farmer workspace before accessing lands.');
      }
      const { tenantId, farmerId, sessionToken, isValid } = dataIsolation.getIsolationContext();
      if (!sessionToken) {
        throw new Error('Please log in before accessing lands.');
      }

      if (isValid && tenantId && farmerId) {
        const headers = dataIsolation.getIsolationHeaders();
        console.log('🌐 [LandsAPI] Headers ready:', {
          tenantId: headers['x-tenant-id']?.substring(0, 8) + '…',
          farmerId: headers['x-farmer-id']?.substring(0, 8) + '…',
        });
        return {
          ...headers,
          apikey: SUPABASE_CONFIG.ANON_KEY,
          Authorization: `Bearer ${SUPABASE_CONFIG.ANON_KEY}`,
          'Content-Type': 'application/json',
        };
      }

      console.log(`🌐 [LandsAPI] Waiting for auth context (attempt ${attempt}/${maxAttempts})…`);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    console.error('❌ [LandsAPI] Auth context never became valid');
    throw new Error('Please ensure you are logged in before accessing lands.');
  }

  private async fetchWithRetry(
    url: string, 
    options: RequestInit, 
    retries = MAX_RETRIES
  ): Promise<Response> {
    let lastError: Error | null = null;
    const headers = new Headers(options.headers);
    const controller = new AbortController();
    const checkScope = () => {
      const scope = dataIsolation.getIsolationContext();
      const { account, workspaceSwitching } = useAccountStore.getState();
      if (workspaceSwitching || (account?.activeRole && account.activeRole !== 'FARMER') ||
          scope.farmerId !== headers.get('x-farmer-id') || scope.tenantId !== headers.get('x-tenant-id') ||
          scope.sessionToken !== headers.get('x-session-token')) controller.abort();
    };
    const unsubscribeAccount = useAccountStore.subscribe(checkScope);
    const unsubscribeAuth = useAuthStore.subscribe(checkScope);
    checkScope();
    try {
    
    for (let i = 0; i <= retries; i++) {
      try {
        if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const response = await fetch(url, { ...options, signal: controller.signal });
        if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        return response;
      } catch (error) {
        if (controller.signal.aborted) throw error;
        lastError = error as Error;
        console.warn(`🌐 [LandsAPI] Fetch failed (attempt ${i + 1}/${retries + 1}):`, error);
        
        if (i < retries) {
          await new Promise(resolve => setTimeout(resolve, RETRY_DELAY * (i + 1)));
        }
      }
    }
    
    throw lastError || new Error('Request failed after retries');
    } finally {
      unsubscribeAccount();
      unsubscribeAuth();
    }
  }

  async fetchLands(opts?: { since?: string | null }): Promise<LandData[]> {
    try {
      const headers = await this.getHeaders();
      const url = opts?.since
        ? `${LANDS_API_URL}?since=${encodeURIComponent(opts.since)}`
        : LANDS_API_URL;

      const response = await this.fetchWithRetry(url, {
        method: 'GET',
        headers,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch lands');
      }

      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('❌ [LandsAPI] Error fetching lands:', error);
      throw error;
    }
  }

  async analytics(range: string): Promise<import('@/lib/analytics/analyticsContract').AnalyticsPayload> {
    const response = await this.fetchWithRetry(`${LANDS_API_URL}?action=analytics&range=${encodeURIComponent(range)}`, {
      method: 'GET', headers: await this.getHeaders(),
    });
    if (!response.ok) throw new Error('Analytics unavailable');
    return response.json();
  }

  /** Authenticated saved report and durable SoilGrids job contract. POST is never auto-retried. */
  async soil(landId: string, start = false): Promise<import('./soil/soilReport').SoilState> {
    const headers = await this.getHeaders();
    const response = await fetch(`${LANDS_API_URL}?action=soil&land_id=${encodeURIComponent(landId)}`, {
      method: start ? 'POST' : 'GET', headers, signal: AbortSignal.timeout(30000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.code || 'SOIL_READ_FAILED');
    return body;
  }

  /**
   * The farmer's own irrigation equipment for a land and the litres an hour it
   * delivers. With a patch the fields in it are saved first. Never auto-retried.
   */
  async irrigationSetup(
    landId: string,
    patch?: import('@/lib/irrigationSetupForm').IrrigationSetupPatch,
  ): Promise<import('@/lib/irrigationSetupForm').IrrigationSetupState> {
    const headers = await this.getHeaders();
    const response = await fetch(`${LANDS_API_URL}?action=irrigation-setup&land_id=${encodeURIComponent(landId)}`, {
      method: patch ? 'PUT' : 'GET', headers, body: patch ? JSON.stringify(patch) : undefined, signal: AbortSignal.timeout(30000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.code || 'IRRIGATION_SETUP_FAILED');
    return body;
  }

  /** How a plot's area is used by its crop blocks, and what is free. */
  async plotUse(plotId: string): Promise<PlotUseState> {
    const headers = await this.getHeaders();
    const response = await this.fetchWithRetry(`${LANDS_API_URL}?action=crop-block&land_id=${encodeURIComponent(plotId)}`, { method: 'GET', headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.code || 'CROP_BLOCK_READ_FAILED');
    return body;
  }

  /** Save a crop block of the given area on a plot. Never auto-retried: a repeat would save a second block. */
  async createCropBlock(plotId: string, areaAcres: number): Promise<PlotUseState & { data: CropBlockLand }> {
    const headers = await this.getHeaders();
    const response = await fetch(`${LANDS_API_URL}?action=crop-block&land_id=${encodeURIComponent(plotId)}`, {
      method: 'POST', headers, body: JSON.stringify({ area_acres: areaAcres }), signal: AbortSignal.timeout(30000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.code || 'CROP_BLOCK_SAVE_FAILED');
    return body;
  }

  /** Correct the area of a crop block that carries no crop now. Never auto-retried, like the save above. */
  async resizeCropBlock(blockId: string, areaAcres: number): Promise<PlotUseState & { data: CropBlockLand }> {
    const headers = await this.getHeaders();
    const response = await fetch(`${LANDS_API_URL}?action=crop-block&land_id=${encodeURIComponent(blockId)}`, {
      method: 'PUT', headers, body: JSON.stringify({ area_acres: areaAcres }), signal: AbortSignal.timeout(30000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.code || 'CROP_BLOCK_SAVE_FAILED');
    return body;
  }

  /** Satellite rows for one owned land, read server-side (browser row rules refuse them). */
  async fetchSatellite(landId: string): Promise<any> {
    const headers = await this.getHeaders();
    const response = await this.fetchWithRetry(`${LANDS_API_URL}?action=satellite&land_id=${encodeURIComponent(landId)}`, { method: 'GET', headers });
    if (!response.ok) { const e = await response.json().catch(() => ({})); throw new Error(e.error || 'Failed to load satellite data'); }
    return response.json();
  }

  /** Signed URLs for field pictures of owned lands. */
  async signSatellite(paths: string[]): Promise<Record<string, string>> {
    const headers = await this.getHeaders();
    const response = await this.fetchWithRetry(`${LANDS_API_URL}?action=sign-satellite`, { method: 'POST', headers: { ...(headers as Record<string, string>), 'Content-Type': 'application/json' }, body: JSON.stringify({ paths }) });
    if (!response.ok) return {};
    return (await response.json()).urls || {};
  }

  async createLand(landData: Omit<LandData, 'id'>): Promise<LandData> {
    // Validate required fields before sending
    if (!landData.name?.trim()) {
      throw new Error('Land name is required');
    }
    if (!landData.area_acres || landData.area_acres <= 0) {
      throw new Error('Valid area is required');
    }

    // Check network connectivity first
    if (!navigator.onLine) {
      throw new Error('No internet connection. Please connect and try again.');
    }

    let headers: HeadersInit;
    try {
      headers = await this.getHeaders();
    } catch (headerError) {
      console.error('❌ [LandsAPI] Header error:', headerError);
      throw headerError;
    }
    
    console.log('🌐 [LandsAPI] Creating land:', {
      name: landData.name,
      area_acres: landData.area_acres,
      hasBoundary: !!landData.boundary_polygon_old
    });

    try {
      const response = await this.fetchWithRetry(LANDS_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(landData),
      });

      if (!response.ok) {
        let errorMessage = 'Failed to create land';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.details || errorData.message || errorMessage;
          console.error('❌ [LandsAPI] Create failed:', errorData);
        } catch (parseError) {
          console.error('❌ [LandsAPI] Failed to parse error response');
        }
        
        // Handle specific HTTP status codes
        if (response.status === 401 || response.status === 403) {
          throw new Error('Session expired. Please log in again.');
        } else if (response.status >= 500) {
          throw new Error('Server error. Please try again later.');
        }
        
        throw new Error(errorMessage);
      }

      const result = await response.json();
      console.log('✅ [LandsAPI] Land created:', result.data?.id);
      return result.data;
    } catch (error: any) {
      // Re-throw if already a proper error
      if (error.message) {
        throw error;
      }
      console.error('❌ [LandsAPI] Network error:', error);
      throw new Error('Network error. Please check your connection and try again.');
    }
  }

  async updateLand(id: string, landData: Partial<LandData>): Promise<LandData> {
    try {
      const headers = await this.getHeaders();
      const response = await this.fetchWithRetry(`${LANDS_API_URL}/${id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(landData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update land');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('❌ [LandsAPI] Error updating land:', error);
      throw error;
    }
  }

  async deleteLand(id: string): Promise<void> {
    console.log('🗑️ [LandsAPI] Initiating soft delete for land:', id);
    
    // Check network connectivity first
    if (!navigator.onLine) {
      throw new Error('No internet connection. Please connect and try again.');
    }
    
    try {
      const headers = await this.getHeaders();
      console.log('🗑️ [LandsAPI] Making DELETE request to:', `${LANDS_API_URL}/${id}`);
      
      const response = await this.fetchWithRetry(`${LANDS_API_URL}/${id}`, {
        method: 'DELETE',
        headers,
      });

      console.log('🗑️ [LandsAPI] DELETE response status:', response.status);

      if (!response.ok) {
        let errorMessage = 'Failed to remove land';
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
          console.error('❌ [LandsAPI] Delete failed:', error);
        } catch (parseError) {
          console.error('❌ [LandsAPI] Failed to parse error response');
        }
        
        // Handle specific HTTP status codes
        if (response.status === 401 || response.status === 403) {
          throw new Error('Session expired. Please log in again.');
        } else if (response.status === 404) {
          throw new Error('Land not found or already removed.');
        } else if (response.status >= 500) {
          throw new Error('Server error. Please try again later.');
        }
        
        throw new Error(errorMessage);
      }
      
      console.log('✅ [LandsAPI] Land soft deleted successfully:', id);
    } catch (error: any) {
      console.error('❌ [LandsAPI] Error deleting land:', {
        landId: id,
        error: error?.message || error,
        stack: error?.stack
      });
      throw error;
    }
  }

  async fetchLandById(id: string): Promise<LandData | null> {
    try {
      const headers = await this.getHeaders();
      
      console.log('🌐 [LandsAPI] Fetching land by ID:', id);
      
      const response = await this.fetchWithRetry(`${LANDS_API_URL}/${id}`, {
        method: 'GET',
        headers,
      });

      if (!response.ok) {
        if (response.status === 404) {
          console.log('⚠️ [LandsAPI] Land not found:', id);
          return null;
        }
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch land');
      }

      const result = await response.json();
      console.log('✅ [LandsAPI] Land fetched:', result.data?.name);
      return result.data || null;
    } catch (error) {
      console.error('❌ [LandsAPI] Error fetching land by ID:', error);
      return null;
    }
  }

  /**
   * AI context inference for a brand-new land.
   * Calls lands-api?action=infer-context with the polygon centroid and
   * returns reverse-geocoded location, elevation and neighbour-mode
   * suggestions for soil / water / irrigation / current crop.
   */
  async inferLandContext(
    centroid: { lat: number; lng: number },
    language: string = 'en',
  ): Promise<any> {
    if (!navigator.onLine) {
      throw new Error('No internet connection. AI suggestions unavailable.');
    }
    const headers = await this.getHeaders();
    const response = await this.fetchWithRetry(
      `${LANDS_API_URL}?action=infer-context`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ centroid, language }),
      },
    );
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'AI suggestion failed');
    }
    const result = await response.json();
    return {
      fields: result.fields || {},
      confidence: result.confidence || {},
      sources: result.sources || {},
      crops: result.crops || [],
    };
  }
}

export const landsApi = new LandsApiService();