import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase, getSessionToken } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

interface CropGrowthUpload {
  id: string;
  land_id: string;
  farmer_id: string;
  tenant_id: string;
  file_url: string;
  file_type: string;
  thumbnail_url?: string;
  upload_timestamp: string;
  capture_location?: any;
  weather_at_capture?: any;
  ndvi_at_capture?: number;
  notes?: string;
  is_processed: boolean;
  processing_error?: string;
  created_at: string;
}

interface CropGrowthAnalysis {
  id: string;
  upload_id: string;
  land_id: string;
  crop_current_status: string;
  detected_growth_stage?: string;
  expected_growth_stage?: string;
  growth_stage_deviation?: string;
  visual_observation_summary: string;
  detected_issues?: any;
  canopy_health_score?: number;
  uniformity_score?: number;
  ndvi_weather_correlation?: string;
  signal_confidence?: string;
  next_3_day_prediction?: string;
  next_7_day_prediction?: string;
  next_14_day_prediction?: string;
  risk_level?: string;
  risk_factors?: any;
  yield_impact_estimate?: string;
  recommended_actions?: any;
  schedule_updates?: any;
  farmer_message: string;
  created_at: string;
}

interface CropGrowthAlert {
  id: string;
  land_id: string;
  alert_type: 'observation' | 'action_required' | 'critical_risk';
  alert_category: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger';
  recommended_action?: string;
  action_deadline?: string;
  is_read: boolean;
  is_actioned: boolean;
  created_at: string;
}

/**
 * One photo check of this land, as the central photo tool stored it (crop_photo_diagnosis).
 * `perception` is what the vision model saw — crop check, visible stage, signs — and nothing else:
 * advice comes from the Decision Brain, not from this row.
 */
export interface CropPhotoEvidence {
  id: string;
  status: string;
  purpose: string;
  created_at: string;
  perception: {
    crop_check?: { status?: 'match' | 'mismatch' | 'uncertain'; seen_crop_code?: string | null; confidence?: number } | null;
    stage_observation?: { stage_code?: string | null; confidence?: number } | null;
    observations?: Array<{ observation_code: string; confidence: number }> | null;
  } | null;
}

export function useCropGrowthTracking(landId?: string, farmerId?: string, tenantId?: string) {
  const { i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Fetch uploads for a land
  const { data: uploads, isLoading: uploadsLoading, refetch: refetchUploads } = useQuery({
    queryKey: ['crop-growth-uploads', landId],
    queryFn: async () => {
      if (!landId) return [];
      
      // SPRINT 3: cap to last 50 uploads per land to keep payload small.
      const { data, error } = await supabase
        .from('crop_growth_uploads')
        .select('*')
        .eq('land_id', landId)
        .order('upload_timestamp', { ascending: false })
        .limit(50);

      if (error) throw error;
      return data as CropGrowthUpload[];
    },
    enabled: !!landId
  });

  // Fetch latest analysis for a land
  const { data: latestAnalysis, isLoading: analysisLoading, refetch: refetchAnalysis } = useQuery({
    queryKey: ['crop-growth-analysis', landId],
    queryFn: async () => {
      if (!landId) return null;
      
      const { data, error } = await supabase
        .from('crop_growth_analysis')
        .select('*')
        .eq('land_id', landId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data as CropGrowthAnalysis | null;
    },
    enabled: !!landId
  });

  // Newest photo check of this land from the central photo tool (CropPhotoCapture -> crop_photo_diagnosis).
  // The page's "Take photo" button writes here; crop_growth_analysis above is the older store.
  const { data: latestEvidence, isLoading: evidenceLoading, refetch: refetchEvidence } = useQuery({
    queryKey: ['crop-photo-evidence', landId],
    queryFn: async () => {
      if (!landId) return null;

      const { data, error } = await supabase
        .from('crop_photo_diagnosis')
        .select('id, status, purpose, created_at, perception')
        .eq('land_id', landId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data as unknown as CropPhotoEvidence | null;
    },
    enabled: !!landId
  });

  // Fetch all analyses for trend view
  const { data: analysisHistory } = useQuery({
    queryKey: ['crop-growth-analysis-history', landId],
    queryFn: async () => {
      if (!landId) return [];
      
      const { data, error } = await supabase
        .from('crop_growth_analysis')
        .select('*')
        .eq('land_id', landId)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) throw error;
      return data as CropGrowthAnalysis[];
    },
    enabled: !!landId
  });

  // Fetch active alerts
  const { data: alerts, refetch: refetchAlerts } = useQuery({
    queryKey: ['crop-growth-alerts', landId],
    queryFn: async () => {
      if (!landId) return [];
      
      // SPRINT 3: cap unread alerts to 50.
      const { data, error } = await supabase
        .from('crop_growth_alerts')
        .select('*')
        .eq('land_id', landId)
        .eq('is_read', false)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return data as CropGrowthAlert[];
    },
    enabled: !!landId
  });

  // Analyze uploaded media — R2-P1 (2026-08-30): the server (ai-crop-scan growth_tracking)
  // derives crop, cycle, expected stage, NDVI and geofence itself from the upload + land rows.
  // The client sends identifiers only. The former client-side stage calendar (germination/
  // seedling/vegetative/flowering/maturity by day count) and the reads of non-existent columns
  // (lands.sowing_date, lands.crop_name, ndvi_data.recorded_at) are removed: they produced
  // an 'unknown' expected stage and a hardcoded calendar that primed the vision model.
  const analyzeUpload = useCallback(async (upload: CropGrowthUpload): Promise<any> => {
    if (!landId || !farmerId || !tenantId) {
      toast.error('Missing required context');
      return null;
    }

    setIsAnalyzing(true);

    try {
      const { data, error } = await supabase.functions.invoke('ai-crop-scan', {
        body: {
          images: [upload.file_url],
          mode: 'growth_tracking',
          uploadId: upload.id,
          landId,
          farmerId,
          tenantId,
          language: i18n.language,
        },
        headers: { 'x-session-token': getSessionToken() || '' },
      });

      if (error) throw error;

      if (!data?.success) {
        // Server returns machine-readable codes: CROP_IDENTITY_UNRESOLVED, STAGE_ONTOLOGY_MISSING,
        // UPLOAD_LAND_MISMATCH, LAND_OWNERSHIP_MISMATCH — surfaced verbatim, never masked.
        throw new Error(data?.code ? `${data.code}: ${data.error ?? ''}` : (data?.error || 'Analysis failed'));
      }

      await refetchAnalysis();
      await refetchAlerts();

      const ev = data.analysis?.evidence;
      if (ev && ev.evidence_grade === false) {
        // The photo was narrated but does NOT count as stage evidence (off-farm, unverified
        // location, crop mismatch, unusable image or undetermined stage).
        toast.warning(`Photo analysed, but not usable as stage evidence: ${(ev.conflicts || []).join(', ') || 'see details'}`);
      } else {
        toast.success('Analysis complete');
      }
      return data.analysis;
    } catch (error) {
      console.error('Analysis error:', error);
      toast.error('Failed to analyze photo');
      return null;
    } finally {
      setIsAnalyzing(false);
    }
  }, [landId, farmerId, tenantId, i18n.language, refetchAnalysis, refetchAlerts]);

  // Mark alert as read
  const markAlertRead = useMutation({
    mutationFn: async (alertId: string) => {
      const { error } = await supabase
        .from('crop_growth_alerts')
        .update({ is_read: true })
        .eq('id', alertId);

      if (error) throw error;
    },
    onSuccess: () => {
      refetchAlerts();
    }
  });

  // Mark alert as actioned
  const markAlertActioned = useMutation({
    mutationFn: async (alertId: string) => {
      const { error } = await supabase
        .from('crop_growth_alerts')
        .update({ 
          is_actioned: true,
          actioned_at: new Date().toISOString()
        })
        .eq('id', alertId);

      if (error) throw error;
    },
    onSuccess: () => {
      refetchAlerts();
      toast.success('Marked as done');
    }
  });

  return {
    uploads,
    uploadsLoading,
    latestAnalysis,
    analysisLoading,
    latestEvidence,
    evidenceLoading,
    analysisHistory,
    alerts,
    isAnalyzing,
    analyzeUpload,
    markAlertRead: markAlertRead.mutate,
    markAlertActioned: markAlertActioned.mutate,
    refetch: () => {
      refetchUploads();
      refetchAnalysis();
      refetchEvidence();
      refetchAlerts();
    }
  };
}
