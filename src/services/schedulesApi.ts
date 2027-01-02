import { dataIsolation } from './dataIsolationService';
import { farmerScopedFetch } from '@/lib/farmerScopedFetch';
import { SUPABASE_CONFIG, getSupabaseFunctionUrl } from '@/config/supabase';
import type { ScheduleReviewDraft } from '@/components/schedule/ScheduleReviewDrafts';

const SCHEDULES_API_URL = getSupabaseFunctionUrl('schedules-api');
const MAX_RETRIES = 2;
const RETRY_DELAY = 1000;

export interface ScheduleData {
  id: string;
  farmer_id: string;
  land_id: string;
  tenant_id: string;
  crop_name: string;
  crop_id?: string | null;
  crop_variety?: string;
  sowing_date: string;
  expected_harvest_date?: string;
  status: string;
  is_active: boolean;
  ai_generated?: boolean;
  generation_params?: any;
  schedule_summary?: any;
  weather_adjustments?: any;
  created_at: string;
  updated_at: string;
}

class SchedulesApiService {
  async fetchReviewDrafts(landId: string): Promise<ScheduleReviewDraft[]> {
    const headers = await this.getHeaders();
    const url = `${SCHEDULES_API_URL}/review-drafts?${new URLSearchParams({ land_id: landId })}`;
    const response = await this.fetchWithRetry(url, { method: 'GET', headers });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to fetch schedule reviews');
    return result.drafts || [];
  }

  private async getHeaders(): Promise<HeadersInit> {
    let attempts = 0;
    const maxAttempts = 5;
    
    while (attempts < maxAttempts) {
      const { tenantId, farmerId, isValid } = dataIsolation.getIsolationContext();
      
      if (isValid && tenantId && farmerId) {
        const headers = dataIsolation.getIsolationHeaders();
        console.log('🌐 [SchedulesAPI] Headers ready:', { 
          tenantId: headers['x-tenant-id'], 
          farmerId: headers['x-farmer-id'] 
        });
        return {
          ...headers,
          apikey: SUPABASE_CONFIG.ANON_KEY,
          Authorization: `Bearer ${SUPABASE_CONFIG.ANON_KEY}`,
        };
      }
      
      console.log(`🌐 [SchedulesAPI] Waiting for context (attempt ${attempts + 1}/${maxAttempts})...`);
      await new Promise(resolve => setTimeout(resolve, 300));
      attempts++;
    }
    
    console.error('❌ [SchedulesAPI] Context never became valid after waiting');
    throw new Error('Please ensure you are logged in before accessing schedules');
  }

  private async fetchWithRetry(
    url: string, 
    options: RequestInit, 
    retries = MAX_RETRIES
  ): Promise<Response> {
    let lastError: Error | null = null;
    
    for (let i = 0; i <= retries; i++) {
      try {
        const response = await farmerScopedFetch(url, options);
        return response;
      } catch (error) {
        // Cancelled because the person left the Farmer workspace: do not retry.
        if ((error as Error).name === 'AbortError') throw error;
        lastError = error as Error;
        console.warn(`🌐 [SchedulesAPI] Fetch failed (attempt ${i + 1}/${retries + 1}):`, error);
        
        if (i < retries) {
          await new Promise(resolve => setTimeout(resolve, RETRY_DELAY * (i + 1)));
        }
      }
    }
    
    throw lastError || new Error('Request failed after retries');
  }

  async fetchSchedules(landId?: string, opts?: { since?: string | null; limit?: number }): Promise<ScheduleData[]> {
    try {
      const headers = await this.getHeaders();
      const params = new URLSearchParams();
      if (landId) params.set('land_id', landId);
      if (opts?.since) params.set('since', opts.since);
      if (opts?.limit) params.set('limit', String(opts.limit));
      const qs = params.toString();
      const url = qs ? `${SCHEDULES_API_URL}?${qs}` : SCHEDULES_API_URL;
      
      const response = await this.fetchWithRetry(url, {
        method: 'GET',
        headers,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch schedules');
      }

      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('❌ [SchedulesAPI] Error fetching schedules:', error);
      throw error;
    }
  }

  async fetchScheduleById(id: string): Promise<ScheduleData | null> {
    try {
      const headers = await this.getHeaders();
      
      const response = await this.fetchWithRetry(`${SCHEDULES_API_URL}/${id}`, {
        method: 'GET',
        headers,
      });

      if (!response.ok) {
        if (response.status === 404) {
          return null;
        }
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch schedule');
      }

      const result = await response.json();
      return result.data || null;
    } catch (error) {
      console.error('❌ [SchedulesAPI] Error fetching schedule:', error);
      return null;
    }
  }

  async deleteSchedule(id: string): Promise<void> {
    try {
      const headers = await this.getHeaders();
      const response = await this.fetchWithRetry(`${SCHEDULES_API_URL}/${id}`, {
        method: 'DELETE',
        headers,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete schedule');
      }
    } catch (error) {
      console.error('❌ [SchedulesAPI] Error deleting schedule:', error);
      throw error;
    }
  }

  async fetchTasks(
    scheduleId?: string,
    opts?: { since?: string | null; limit?: number; cursor?: string | null }
  ): Promise<any[]> {
    try {
      const headers = await this.getHeaders();
      const params = new URLSearchParams();
      if (scheduleId) params.set('schedule_id', scheduleId);
      if (opts?.since) params.set('since', opts.since);
      if (opts?.limit) params.set('limit', String(opts.limit));
      if (opts?.cursor) params.set('cursor', opts.cursor);
      const qs = params.toString();
      const url = qs
        ? `${SCHEDULES_API_URL}/tasks?${qs}`
        : `${SCHEDULES_API_URL}/tasks`;
      
      const response = await this.fetchWithRetry(url, {
        method: 'GET',
        headers,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch tasks');
      }

      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('❌ [SchedulesAPI] Error fetching tasks:', error);
      throw error;
    }
  }

  /**
   * PHASE 0 (security): all task mutations go through the authenticated
   * schedules-api with server-side ownership checks. Never write to
   * schedule_tasks directly from the client.
   */
  async updateTask(taskId: string, updates: Record<string, unknown>): Promise<any> {
    const headers = await this.getHeaders();
    const response = await this.fetchWithRetry(`${SCHEDULES_API_URL}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Failed to update task');
    }
    const result = await response.json();
    return result.data;
  }

  async setTaskCompletion(
    taskId: string,
    completed: boolean,
    completedAt?: string,
    actualResources?: Record<string, number> | null,
  ): Promise<any> {
    const headers = await this.getHeaders();
    // Keep the same operation key across fetchWithRetry attempts.
    const operationId = crypto.randomUUID();
    const response = await this.fetchWithRetry(`${SCHEDULES_API_URL}/tasks/${taskId}/complete`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed, completed_at: completedAt, operation_id: operationId, actual_resources: actualResources ?? null }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      // The server's code (e.g. TASK_NOT_DUE_YET with due_date) lets the screen say why in the farmer's language.
      throw Object.assign(new Error(error.error || 'Failed to update task status'), { code: error.code, dueDate: error.due_date });
    }
    const result = await response.json();
    return result.data;
  }
}


export const schedulesApi = new SchedulesApiService();
