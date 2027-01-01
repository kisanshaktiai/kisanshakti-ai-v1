// EnhancedAIChatInterface = container (state/history/send).
// ModernChatUI = per-message renderer.
// All message-bubble/card changes go in ModernChatUI or the card components it imports.
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { CropImage } from '@/components/crops/CropImage';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { 
  Send, Mic, MicOff, Loader2, Bot, 
  RefreshCw, Wifi, WifiOff, MessageSquare, Mountain, 
  Paperclip, Camera, Image, ArrowLeft,
  Search, X, Clock, MessageCircle, Check, AlertCircle, ChevronDown, Sparkles
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import '@/living/living.css';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { supabase, supabaseWithAuth, getSessionToken } from '@/integrations/supabase/client';
import { getChatAttachmentUrl, uploadChatImage, uploadCompressedVideo } from '@/utils/chatImageStorage';
import { useAuthStore } from '@/stores/authStore';
import { useTenant } from '@/contexts/TenantContext';
import { landsApi } from '@/services/landsApi';
import { localDB } from '@/services/localDB';
import { chatSyncService } from '@/services/chatSyncService';
import { LandContextCard } from './LandContextCard';
import { GeneralChatWelcomeCard } from './GeneralChatWelcomeCard';
import { ResponseSectionCard } from './ResponseSectionCard';
import { ModernChatUI } from './ModernChatUI';
// 2026-09-23: diagnostic photos use the central capture tool (land-bound evidence).
import { CropPhotoCapture } from '@/components/Photo/CropPhotoCapture';
import { VisionAnalysisCard, type VisionAnalysisResult } from './VisionAnalysisCard';
import { DecisionBrainCards, type DecisionBrainResponse } from './DecisionBrainCards';
import { DiagnosticResponseCard } from './DiagnosticResponseCard';
import FarmingModeBadge, { type FarmingMode } from './FarmingModeBadge';
import { useFarmingModeHydration } from '@/hooks/useFarmingModeHydration';

import { CropRecommendationCard } from './CropRecommendationCard';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useLanguageStore } from '@/stores/languageStore';
import { useEntitlements } from '@/hooks/useEntitlements';
import { ChatQuotaHeader } from '@/components/subscription/ChatQuotaHeader';
import { ChatQuotaBanner } from '@/components/subscription/ChatQuotaBanner';
import GeneralChatLandPicker from './GeneralChatLandPicker';
import { useQueryClient } from '@tanstack/react-query';
import { prefetchLandChatContext, useLandChatContext } from '@/hooks/useLandChatContext';
import { readChosenLand, rememberChosenLand } from '@/living/useChosenLand';
import { useCropNames } from '@/hooks/useCropNames';
import { formatResolvedStage } from '@/lib/cropStage';
import type { Message } from './types';
import { useChatWorkingSteps, cleanWorkingSteps } from '@/hooks/useChatWorkingSteps';
import { ChatWorkingCard } from './ChatWorkingSteps';
import { normalizeConfidencePct } from './types';

// Message status type for optimistic updates
export type MessageStatus = 'sending' | 'sent' | 'failed' | 'synced';


export function EnhancedAIChatInterface() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { tenant, isLoading: isTenantLoading } = useTenant();
  const langStore = useLanguageStore();
  const language = langStore.currentLanguage || 'en';
  const isOnline = useOfflineStatus();
  
  const [activeTab, setActiveTab] = useState('general');
  const [lands, setLands] = useState<any[]>([]);
  const queryClient = useQueryClient();

  /**
   * Prefetch the full land-scoped chat context (land row, active crop +
   * variety + sowing date, latest soil, latest NDVI, live weather + daily
   * metrics) the moment the farmer taps a land tab, so the welcome card
   * and downstream orchestrator request paint with real data on first
   * frame. See `useLandChatContext` for the exact columns and tables.
   */
  const selectLandTab = React.useCallback(
    (landId: string) => {
      setActiveTab(landId);
      // One chosen land across Field, Day, Land and this chat.
      rememberChosenLand(landId);
      if (tenant?.id && user?.id) {
        prefetchLandChatContext(queryClient, landId, tenant.id, user.id);
      }
    },
    [queryClient, tenant?.id, user?.id],
  );

  // GENERAL-CHAT land context picker:
  //   undefined => not yet chosen for this session (open picker before sending)
  //   null      => farmer explicitly chose "no specific land"
  //   string    => land.id of the chosen land
  const [generalLandId, setGeneralLandId] = useState<string | null | undefined>(undefined);
  const [showGeneralLandPicker, setShowGeneralLandPicker] = useState(false);
  const pendingGeneralSendRef = useRef<string | null>(null);
  
  const [messages, setMessages] = useState<Record<string, Message[]>>({
    general: []
  });
  const [inputValue, setInputValue] = useState('');
  const { aiChat: aiChatEntitlement, bumpUsage, refresh: refreshEntitlements } = useEntitlements();
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  // What the brain is doing right now, when the server reports it (see useChatWorkingSteps).
  const workingSteps = useChatWorkingSteps();
  const [sessionIds, setSessionIds] = useState<Record<string, string>>({});
  // CRITICAL FIX: loadedSessionIds should reset when user changes
  const [loadedSessionIds, setLoadedSessionIds] = useState<Set<string>>(new Set());
  const [hasEverHadMessages, setHasEverHadMessages] = useState<Record<string, boolean>>({});
  
  // CRITICAL FIX (2026-01-14): Reset loaded state when user OR tenant changes (re-login scenario)
  const prevUserIdRef = useRef<string | null>(null);
  const prevTenantIdRef = useRef<string | null>(null);
  useEffect(() => {
    const userChanged = user?.id && user.id !== prevUserIdRef.current;
    const tenantChanged = tenant?.id && tenant.id !== prevTenantIdRef.current;
    
    if (userChanged || tenantChanged) {
      // Reset all loaded states when user/tenant changes to force reload
      setLoadedSessionIds(new Set());
      setSessionIds({});
      setMessages({ general: [] });
      setHasEverHadMessages({});
      setLands([]);
      
      // CRITICAL: Re-initialize localDB for new tenant
      if (tenant?.id) {
        localDB.initializeWithTenant(tenant.id).catch(console.error);
      }
      
      if (import.meta.env.DEV) {
        console.log('🔄 [Chat] Reset state for user/tenant change:', { 
          userId: user?.id, 
          tenantId: tenant?.id,
          userChanged,
          tenantChanged
        });
      }
      
      prevUserIdRef.current = user?.id || null;
      prevTenantIdRef.current = tenant?.id || null;
    }
  }, [user?.id, tenant?.id]);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  // One preview address per attached picture, made once and released when the list changes.
  const [attachmentPreviews, setAttachmentPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = attachedFiles.map((file) => (file.type.startsWith('image/') ? URL.createObjectURL(file) : ''));
    setAttachmentPreviews(urls);
    return () => urls.forEach((url) => url && URL.revokeObjectURL(url));
  }, [attachedFiles]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [dynamicQuickReplies, setDynamicQuickReplies] = useState<Record<string, string[]>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // Land tabs: the header opens and closes "what I know about this land".
  const [showLandContext, setShowLandContext] = useState(false);
  const cropNameOf = useCropNames();
  // Bring the selected pill into view when the land changes (it may be off-screen in a long row).
  const landPillsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    landPillsRef.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [activeTab, lands.length]);
  const { context: landContext } = useLandChatContext(activeTab !== 'general' ? activeTab : undefined);
  // Land-scoped farming mode (SSOT: crop_schedules.farming_type → land_crops → farmers).
  // Hydrated on chat open (cached mirror for instant paint), refreshed from response metadata.
  // FIX 5 (2026-08-19): on the "general" tab there is no land in the tab id, which
  // used to skip the land-scoped SSOT entirely. Resolve the farmer's most recently
  // updated land and use it for HYDRATION ONLY (active tab is unchanged).
  const [hydrationFallbackLandId, setHydrationFallbackLandId] = useState<string | null>(null);
  useEffect(() => {
    if (activeTab !== 'general' || !user?.id || !tenant?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabaseWithAuth(user.id, tenant.id)
          .from('lands')
          .select('id')
          .eq('farmer_id', user.id)
          .eq('tenant_id', tenant.id)
          .order('updated_at', { ascending: false })
          .limit(1);
        if (!cancelled) setHydrationFallbackLandId(data?.[0]?.id ?? null);
      } catch {
        /* hydration fallback is best-effort */
      }
    })();
    return () => { cancelled = true; };
  }, [activeTab, user?.id, tenant?.id]);

  const { farmingMode, setFarmingMode } = useFarmingModeHydration({
    landId: activeTab !== 'general' ? activeTab : hydrationFallbackLandId,
    farmerId: user?.id,
    tenantId: tenant?.id,
  });


  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [showPhotoTool, setShowPhotoTool] = useState(false);
  const [photoToolFiles, setPhotoToolFiles] = useState<File[]>([]);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [pendingVisionAnalysis, setPendingVisionAnalysis] = useState<{
    imageUrl?: string;
    videoUrl?: string;
    result?: VisionAnalysisResult;
    error?: string;
  } | null>(null);
  const [sessionStartTime, setSessionStartTime] = useState<Record<string, Date>>({});
  const [isLoadingSuggestion, setIsLoadingSuggestion] = useState(false);

  // ═══════════════════════════════════════════════════════════════════════════
  // 🔔 PROACTIVE-ALERT → CHAT ENTRY (land-scoped, fresh session, AI question)
  // URL: /app/chat?landId=<uuid>&fromAlert=<uuid>&seedSession=new
  // 1) Switch to the correct land tab.
  // 2) Force a brand-new session for that land.
  // 3) Ask the `proactive-question-seed` edge fn to generate the question
  //    in the farmer's language and prefill the composer.
  // ═══════════════════════════════════════════════════════════════════════════
  const [searchParams, setSearchParams] = useSearchParams();

  // This chat is about a land. Unless a link names one (?landId=), open on the
  // land already chosen on Field / Day / Land, else the first active land.
  // "General" stays one tap away in the row of pills.
  const openedOnLandRef = useRef(false);
  useEffect(() => {
    if (openedOnLandRef.current || lands.length === 0) return;
    openedOnLandRef.current = true;
    if (searchParams.get('landId') || searchParams.get('fromAlert')) return;
    const chosenId = readChosenLand();
    const land =
      lands.find((l) => l.id === chosenId) ??
      lands.find((l) => l.is_active !== false) ??
      lands[0];
    if (land) selectLandTab(land.id);
  }, [lands, searchParams, selectLandTab]);
  const seededAlertRef = useRef<string | null>(null);
  // Holds the proactive-alert payload to attach to the NEXT outgoing user message,
  // keyed by tab. Cleared after one use so it never bleeds into subsequent turns.
  const proactiveAlertRef = useRef<Record<string, any>>({});

  // A question spoken in the dock's voice sheet arrives as ?voiceAsk=<text> (with ?landId= when the
  // farmer has a land). It is sent once, as the farmer's own message, through the normal send path,
  // and its answer is read aloud because the farmer asked by voice.
  const [pendingVoiceAsk, setPendingVoiceAsk] = useState<{ text: string; tab: string } | null>(null);
  const voiceAskTakenRef = useRef(false);
  const speakNextReplyRef = useRef(false);
  useEffect(() => {
    const text = searchParams.get('voiceAsk')?.trim();
    if (!text || voiceAskTakenRef.current) return;
    const landIdParam = searchParams.get('landId');
    if (landIdParam && lands.length === 0) return; // wait for lands to load
    if (!user?.id || !tenant?.id) return;
    voiceAskTakenRef.current = true;
    setPendingVoiceAsk({ text, tab: landIdParam && lands.some((l) => l.id === landIdParam) ? landIdParam : 'general' });
    // With a land, the effect below opens that land and clears the link; without one, clear it here.
    if (!landIdParam) setSearchParams({}, { replace: true });
  }, [searchParams, lands, user?.id, tenant?.id, setSearchParams]);

  useEffect(() => {
    const fromAlert = searchParams.get('fromAlert');
    const landIdParam = searchParams.get('landId');
    const seedSession = searchParams.get('seedSession');

    if (!fromAlert && !landIdParam) return;
    if (seededAlertRef.current === (fromAlert || `land:${landIdParam}`)) return;
    if (lands.length === 0 && landIdParam) return; // wait for lands to load
    if (!user?.id || !tenant?.id) return;

    seededAlertRef.current = fromAlert || `land:${landIdParam}`;

    // 1) Switch to the right land tab (fall back to general if invalid)
    if (landIdParam) {
      const landExists = lands.some(l => l.id === landIdParam);
      if (landExists) {
        selectLandTab(landIdParam);
      } else {
        toast({
          title: t('chat.landNotFound', 'Land not found'),
          description: t('chat.openingGeneralChat', 'Opening general chat instead.'),
        });
      }
    }

    const targetTab = (landIdParam && lands.some(l => l.id === landIdParam)) ? landIdParam : 'general';

    // 2) Force a fresh session for this land (clean conversation from the alert)
    if (seedSession === 'new') {
      setMessages(prev => ({ ...prev, [targetTab]: [] }));
      setSessionIds(prev => {
        const next = { ...prev };
        delete next[targetTab];
        return next;
      });
      setLoadedSessionIds(prev => {
        const next = new Set(prev);
        next.delete(targetTab);
        return next;
      });
      setHasEverHadMessages(prev => ({ ...prev, [targetTab]: false }));
    }

    // 3) Ask the AI to generate the farmer-friendly question in their language
    if (fromAlert) {
      (async () => {
        try {
          // Fetch full alert row in parallel so the next outgoing message can carry
          // its Decision-Brain context (NDVI, condition_code, action_text, etc.)
          // straight to the orchestrator. Without this the orchestrator sees a
          // generic free-text question and falls back to monitoring advice.
          const authClient = supabaseWithAuth(user.id, tenant.id);
          const alertPromise = authClient
            .from('proactive_alerts')
            .select('id, alert_category, priority, title_en, title_hi, title_mr, message_en, message_hi, message_mr, action_text_en, action_text_hi, action_text_mr, decision_reasoning, trigger_data, land_id')
            .eq('id', fromAlert)
            .maybeSingle();

          const [seedResult, alertResult] = await Promise.all([
            supabase.functions.invoke('proactive-question-seed', {
              body: { alertId: fromAlert, landId: landIdParam || null, language },
              headers: {
                'x-farmer-id': user?.id || '',
                'x-tenant-id': tenant?.id || '',
              },
            }),
            alertPromise,
          ]);

          const { data, error } = seedResult;
          if (error) throw error;

          // Stash the alert payload for the next user-send to attach to metadata.
          if (alertResult?.data) {
            proactiveAlertRef.current[targetTab] = alertResult.data;
            console.log('[chat] Cached proactive alert for next send:', {
              alert_id: alertResult.data.id,
              category: alertResult.data.alert_category,
              condition_code: (alertResult.data.trigger_data as any)?.condition_code,
            });
          }

          const q = (data as any)?.question?.toString().trim();
          if (q) {
            setInputValue(q);
            // Focus composer so farmer can review and tap Send
            setTimeout(() => inputRef.current?.focus(), 250);
          }
        } catch (err) {
          console.error('[chat] proactive-question-seed failed', err);
          // Soft-fail: leave composer empty, farmer can type their own question
        }
      })();
    }

    // Clear params so refresh doesn't replay the seed
    setSearchParams({}, { replace: true });
  }, [searchParams, lands, user?.id, tenant?.id, language, t, setSearchParams]);

  
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const lastScrollTop = useRef(0);
  const isUserScrollingRef = useRef(false);
  const isAutoScrollingRef = useRef(false);
  const [transcript, setTranscript] = useState('');
  const [touchStart, setTouchStart] = useState(0);
  const [touchEnd, setTouchEnd] = useState(0);
  
  
  const { isListening, startListening: originalStartListening, stopListening } = useSpeechRecognition({
    onTranscript: (text) => setTranscript(text),
    language
  });
  
  const { speak, stop: stopSpeaking, isSpeaking } = useTextToSpeech({
    language: language
  });
  
  // CRITICAL FIX: Improved scroll to bottom with proper timing
  // The opening panel and the land context read from the top: never jump past
  // them. Following the newest message applies only once there are messages
  // and the land context is closed.
  const holdAtTopRef = useRef(false);
  // True once the farmer has scrolled well above the newest message: shows the jump-to-latest button.
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  holdAtTopRef.current = (messages[activeTab] || []).length === 0 || showLandContext;
  const messageCount = (messages[activeTab] || []).length;
  useEffect(() => {
    setShowLandContext(false);
    // A land with no conversation yet opens at the top of its context.
    if (messageCount === 0) scrollAreaRef.current?.scrollTo({ top: 0 });
  }, [activeTab, messageCount]);

  const scrollToBottom = useCallback((force = false) => {
    if (holdAtTopRef.current) return;
    if (!force && isUserScrollingRef.current) return;
    
    const container = scrollAreaRef.current;
    if (!container) return;
    
    // CRITICAL: Use multiple RAF to ensure DOM is fully rendered
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const scrollHeight = container.scrollHeight;
        const clientHeight = container.clientHeight;
        
        // Only scroll if there's content to scroll to
        if (scrollHeight > clientHeight) {
          container.scrollTo({
            top: scrollHeight,
            behavior: force ? 'auto' : 'smooth'
          });
        }
      });
    });
  }, []);

  /** Jump-to-latest button: go to the newest message and follow new ones again. */
  const jumpToLatest = useCallback(() => {
    const container = scrollAreaRef.current;
    if (!container) return;
    isUserScrollingRef.current = false;
    setShowJumpToLatest(false);
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  }, []);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    
    setIsRefreshing(true);
    try {
      const fetchedLands = await landsApi.fetchLands();
      setLands(fetchedLands);
      toast({
        title: t('common.success'),
        description: t('chat.refreshed')
      });
    } catch (error) {
      console.error('Error refreshing:', error);
    } finally {
      setTimeout(() => setIsRefreshing(false), 1000);
    }
  }, [isRefreshing, t]);

  useEffect(() => {
    if (transcript) {
      setInputValue(transcript);
    }
  }, [transcript]);

  // Auto-scroll to bottom when messages change or tab changes
  useEffect(() => {
    const currentMsgs = messages[activeTab] || [];
    if (currentMsgs.length === 0) return;
    
    // CRITICAL FIX: Wait for DOM to fully render before scrolling
    // Use longer timeout and multiple attempts to ensure messages are visible
    const timer1 = setTimeout(() => scrollToBottom(true), 50);
    const timer2 = setTimeout(() => scrollToBottom(true), 150);
    const timer3 = setTimeout(() => scrollToBottom(true), 300);
    
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, [messages, activeTab, scrollToBottom]);

  useEffect(() => {
    if (!sessionStartTime[activeTab] && messages[activeTab]?.length > 0) {
      setSessionStartTime(prev => ({ ...prev, [activeTab]: new Date() }));
    }
  }, [activeTab, messages, sessionStartTime]);

  // Reset the General-tab land context whenever the general session is empty
  // so the picker re-appears for each fresh conversation.
  useEffect(() => {
    if (activeTab === 'general' && (messages.general?.length || 0) === 0) {
      setGeneralLandId(undefined);
    }
  }, [activeTab, messages.general]);

  useEffect(() => {
    const scrollContainer = scrollAreaRef.current;
    if (!scrollContainer) return;

    const handleScroll = () => {
      const currentScrollTop = scrollContainer.scrollTop;
      const scrollHeight = scrollContainer.scrollHeight;
      const clientHeight = scrollContainer.clientHeight;
      
      const isAtBottom = scrollHeight - currentScrollTop - clientHeight < 50;
      // About one message away from the end: closer than that, the button would only be in the way.
      setShowJumpToLatest(scrollHeight - currentScrollTop - clientHeight > 240);
      
      if (currentScrollTop < lastScrollTop.current && !isAtBottom) {
        isUserScrollingRef.current = true;
      } else if (isAtBottom) {
        isUserScrollingRef.current = false;
      }
      
      lastScrollTop.current = currentScrollTop;
    };

    scrollContainer.addEventListener('scroll', handleScroll, { passive: true });
    return () => scrollContainer.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const scrollContainer = scrollAreaRef.current;
    if (!scrollContainer) return;

    const observer = new MutationObserver((mutations) => {
      if (isAutoScrollingRef.current) return;
      
      const hasNewContent = mutations.some(mutation => 
        mutation.type === 'childList' && 
        mutation.addedNodes.length > 0 &&
        Array.from(mutation.addedNodes).some(node => node.nodeType === Node.ELEMENT_NODE)
      );
      
      if (hasNewContent && !isUserScrollingRef.current) {
        scrollToBottom();
      }
    });

    observer.observe(scrollContainer, {
      childList: true,
      subtree: true
    });

    return () => observer.disconnect();
  }, []);

  // ═══════════════════════════════════════════════════════════════════════════
  // ⚡ CACHE-FIRST LOADING - WhatsApp-like Instant Load
  // Load from LocalDB INSTANTLY, then background sync from Supabase
  // ═══════════════════════════════════════════════════════════════════════════
  const loadLandSession = useCallback(async (landId: string | null): Promise<{ sessionId: string | null; messages: Message[]; fromCache: boolean }> => {
    const sessionKey = landId || 'general';
    
    if (!user?.id || !tenant?.id) {
      console.warn(`[Session] Skipping load - user or tenant not ready`);
      return { sessionId: null, messages: [], fromCache: false };
    }
    
    // Helper function to map message from DB to Message type
    const mapMessageFromDB = async (msg: any): Promise<Message> => {
      const metadata = msg.metadata as Record<string, any> | null;
      const rawImageUrl = msg.image_urls?.[0] || metadata?.image_analyzed || undefined;
      const rawVideoUrl = metadata?.video_url || undefined;
      const [imageUrl, videoUrl] = await Promise.all([
        rawImageUrl ? getChatAttachmentUrl(rawImageUrl).then(url => url || rawImageUrl) : Promise.resolve(undefined),
        rawVideoUrl ? getChatAttachmentUrl(rawVideoUrl).then(url => url || rawVideoUrl) : Promise.resolve(undefined),
      ]);
      const analysisResult = metadata?.analysis_result || undefined;
      
      return {
        id: msg.id,
        role: msg.role as 'user' | 'assistant',
        content: msg.content || '',
        timestamp: new Date(msg.created_at),
        imageUrl,
        imageUrls: msg.image_urls || undefined,
        videoUrl,
        messageType: msg.message_type as Message['messageType'] || 'text',
        analysisResult,
        orchestratorType: metadata?.orchestrator_type as Message['orchestratorType'],
        dataAudit: metadata?.data_audit,
        citations: metadata?.citations || undefined,
        traceId: metadata?.trace_id,
        status: 'synced' as MessageStatus,
        analytics: msg.response_time_ms ? {
          responseTime: msg.response_time_ms,
          queryComplexity: metadata?.source
        } : undefined,
        feedback: msg.feedback_rating 
          ? (msg.feedback_rating >= 4 ? 'like' as const : 'dislike' as const) 
          : null,
        // P0 FIX: Reconstruct clarification options from persisted metadata
        advisorCard: metadata?.advisor_card ?? undefined,   // 2026-09-09 farmer advisor card
        workingSteps: (() => { const w = cleanWorkingSteps(metadata?.working_steps); return w.length ? w : undefined; })(),
        clarificationOptions: metadata?.clarification_options ? {
          question: metadata.clarification_options.question,
          options: metadata.clarification_options.options?.map((o: any) => ({
            label: typeof o === 'string' ? o : o.label,
            value: typeof o === 'string' ? o : (o.value || o.label),
            description: typeof o === 'object' ? o.description : undefined,
            observation_key: typeof o === 'object' ? o.observation_key : undefined,
            reference_photo: typeof o === 'object' ? o.reference_photo : undefined
          })),
          selectionType: metadata.clarification_options.selectionType || 'SINGLE_CHOICE'
        } : undefined,
        // P0 FIX: Reconstruct decision brain data for rich card rendering
        decisionBrainResponse: metadata?.decision_brain_data ? {
          primaryActions: (metadata.decision_brain_data.primary_decision ? [metadata.decision_brain_data.primary_decision] : []).map((d: any) => ({
            action: d.action_text || d.action || '',
            reason: d.reason_text || d.reason || '',
            timing: typeof d.timing === 'object' ? (d.timing?.recommended_start || '') : (d.timing || ''),
            ruleSources: Array.isArray(d.rules_applied) ? d.rules_applied : (Array.isArray(d.rule_sources) ? d.rule_sources : []),
            priority: d.priority || 1
          })),
          secondaryActions: (metadata.decision_brain_data.secondary_decisions || []).map((d: any) => ({
            action: d.action_text || d.action || '',
            reason: d.reason_text || d.reason || '',
            timing: typeof d.timing === 'object' ? (d.timing?.recommended_start || '') : (d.timing || ''),
            ruleSources: Array.isArray(d.rules_applied) ? d.rules_applied : (Array.isArray(d.rule_sources) ? d.rule_sources : []),
            priority: d.priority || 2
          })),
          blockedActions: (metadata.decision_brain_data.blocked_actions || []).map((b: any) => ({
            action: b.action || '',
            whyNot: b.reason || b.why_not || '',
            blockedByRules: b.blocked_by_rules || []
          })),
          confidence: {
            riskLevel: metadata.decision_brain_data.risk_level || 'LOW',
            confidence: normalizeConfidencePct(metadata.decision_brain_data.confidence),
            explanations: [],
            rulesApplied: typeof metadata?.rules_applied === 'number' ? metadata.rules_applied : (Array.isArray(metadata?.rules_applied) ? metadata.rules_applied.length : 0)
          },
          farmerMessage: msg.content || '',
          language: msg.language || 'en'
        } : undefined,
        // P0 FIX: Reconstruct diagnostic escalation data
        diagnosticEscalationData: metadata?.diagnostic_escalation_data || undefined
      };
    };
    
    try {
      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 1: Load from LocalDB INSTANTLY (0ms perceived latency)
      // ═══════════════════════════════════════════════════════════════════════
      
      // CRITICAL FIX (2026-01-14): Ensure tenantIsolationService has userId before querying
      // This prevents stale user context in LocalDB queries after re-login
      const { tenantIsolationService } = await import('@/services/tenantIsolationService');
      tenantIsolationService.setUserId(user.id);
      
      // Ensure localDB is initialized for current tenant
      await localDB.initialize();
      
      // CRITICAL FIX: Pass tenantId for multi-tenant isolation
      const cachedMessages = await localDB.getChatMessages(landId, user.id, tenant.id);
      
      console.log(`📱 [Cache-First] Checking LocalDB for tenant ${tenant.id}, ${sessionKey}:`, {
        cachedCount: cachedMessages?.length || 0,
        tenantId: tenant.id,
        userId: user.id,
        landId
      });
      
      if (cachedMessages && cachedMessages.length > 0) {
        console.log(`⚡ [Cache-First] INSTANT load: ${cachedMessages.length} messages for ${sessionKey}`);
        
        const sortedCachedMessages = [...cachedMessages]
          .sort((a, b) => {
            const dt = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
            if (dt !== 0) return dt;
            return (a.role === 'user' ? 0 : 1) - (b.role === 'user' ? 0 : 1);
          });
        const sortedMessages = await Promise.all(sortedCachedMessages.map(mapMessageFromDB));
        
        // Get session ID from cache if available - CRITICAL: Pass farmer ID for isolation
        const sessions = await localDB.getChatSessionsByLand(landId, user.id);
        const cachedSessionId = sessions?.[0]?.id || null;
        
        // PHASE 2: Trigger background sync (non-blocking)
        // This will fetch only NEW messages and merge them
        chatSyncService.debouncedSync(
          landId,
          user.id,
          tenant.id,
          (newMessages) => {
            if (newMessages.length > 0) {
              console.log(`🔄 [Background Sync] Found ${newMessages.length} new messages for ${sessionKey}`);
              
              // Merge new messages into state
              void Promise.all(newMessages.map(mapMessageFromDB)).then((mappedNew) => {
              setMessages(prev => {
                const existing = prev[sessionKey] || [];
                const existingIds = new Set(existing.map(m => m.id));
                const uniqueNew = mappedNew.filter(m => !existingIds.has(m.id));
                
                if (uniqueNew.length === 0) return prev;
                
                return {
                  ...prev,
                  [sessionKey]: [...existing, ...uniqueNew].sort((a, b) => {
                    const dt = a.timestamp.getTime() - b.timestamp.getTime();
                    if (dt !== 0) return dt;
                    return (a.role === 'user' ? 0 : 1) - (b.role === 'user' ? 0 : 1);
                  })
                };
              });
            });
            }
          }
        );
        
        return { sessionId: cachedSessionId, messages: sortedMessages, fromCache: true };
      }
      
      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 2: No cache - Fetch from Supabase (only on first load)
      // ═══════════════════════════════════════════════════════════════════════
      console.log(`📡 [Network] No cache, fetching from Supabase for ${sessionKey}`);
      
      const authClient = supabaseWithAuth(user.id, tenant.id);
      
      // CRITICAL FIX (Phase 2): For General chat, load ALL sessions and their messages
      if (landId === null) {
        // Query ALL general chat sessions (not just the latest)
        const { data: allGeneralSessions, error: sessionsError } = await authClient
          .from('ai_chat_sessions')
          .select('id, updated_at')
          .eq('farmer_id', user.id)
          .eq('tenant_id', tenant.id)
          .is('land_id', null)
          .order('updated_at', { ascending: false });
        
        if (!sessionsError && allGeneralSessions && allGeneralSessions.length > 0) {
          const allSessionIds = allGeneralSessions.map(s => s.id);
          if (import.meta.env.DEV) console.log(`✅ [Supabase] Found ${allSessionIds.length} general sessions`);
          
          // Load messages from ALL general sessions
          // CRITICAL: Filter by tenant_id AND farmer_id for multi-tenant isolation
          const { data: allMessages, error: messagesError } = await authClient
            .from('ai_chat_messages')
            .select('*')
            .in('session_id', allSessionIds)
            .eq('tenant_id', tenant.id)  // CRITICAL: Tenant isolation
            .eq('farmer_id', user.id)
            .order('created_at', { ascending: false })
            .limit(200);
          
          if (!messagesError && allMessages && allMessages.length > 0) {
            if (import.meta.env.DEV) console.log(`✅ [Supabase] Loaded ${allMessages.length} total general messages`);
            
            // Apply filter and dedupe - SMART CONTENT-BASED FILTERING
            const filterDisplayableMessages = (msgs: any[]): any[] => {
              return msgs.filter(msg => {
                // Filter 1: Skip empty content messages
                if (!msg.content || msg.content.trim().length === 0) return false;
                
                const content = msg.content.trim();
                
                // Filter 2: Skip ACTUAL system prompts (NOT farmer messages)
                // These are internal prompts sent TO the LLM, not real farmer questions
                const isSystemPrompt = 
                  content.startsWith('Based on the ') ||
                  content.startsWith('Based on ') && content.includes('provide') ||
                  content.startsWith('🧠 DECISION BRAIN OUTPUT') ||
                  content.startsWith('🧠') ||
                  content.startsWith('[PREVIOUS_RECOMMENDATIONS') ||
                  content.startsWith('Analyze this') ||
                  content.startsWith('Provide ') ||
                  content.includes('DO NOT CHANGE THE FORMAT') ||
                  content.includes('DECISION BRAIN OUTPUT');
                
                if (msg.role === 'user' && isSystemPrompt) {
                  return false;
                }
                
                // Filter 2b: Drop assistant rows persisted with internal debug provenance
                if (msg.role === 'assistant' && (content.includes('layered_rule_result') || content.includes('OPTION_SELECTED path'))) {
                  return false;
                }

                // Filter 3: Skip system acknowledgment messages
                if (content === 'Response generated' || content === 'Processing...') {
                  return false;
                }
                
                // Filter 4: Skip minimal decision brain responses (< 20 chars)
                if (msg.role === 'assistant' && msg.decision_brain_source === true && content.length < 20) {
                  return false;
                }
                
                // KEEP: All other messages including real farmer questions
                return true;
              });
            };
            
            // CRITICAL FIX (2026-08-28): rows arrive newest-first from the query.
            // Reverse to chronological BEFORE sorting so that JS stable sort keeps
            // the correct order for rows sharing an identical created_at timestamp
            // (user question + assistant answer are frequently written in the same ms,
            // which previously rendered the answer above the question).
            const filteredMessages = filterDisplayableMessages([...allMessages].reverse());
            
            // Dedupe by id (in case of duplicates across sessions)
            const seenIds = new Set<string>();
            const uniqueMessages = filteredMessages.filter(msg => {
              if (seenIds.has(msg.id)) return false;
              seenIds.add(msg.id);
              return true;
            });
            
            // Sort by created_at ascending, with a deterministic tie-break:
            // on equal timestamps the user turn must precede the assistant turn.
            const roleRank = (r: string) => (r === 'user' ? 0 : 1);
            uniqueMessages.sort((a, b) => {
              const dt = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
              if (dt !== 0) return dt;
              const dr = roleRank(a.role) - roleRank(b.role);
              if (dr !== 0) return dr;
              return 0;
            });
            
            if (import.meta.env.DEV) console.log(`✅ [Filter] Showing ${uniqueMessages.length} displayable messages`);
            
            const loadedMessages: Message[] = await Promise.all(uniqueMessages.map(mapMessageFromDB));
            
            // Use the most recent active session as the canonical session for new messages
            const { data: canonicalSession } = await authClient
              .from('ai_chat_sessions')
              .select('id')
              .eq('farmer_id', user.id)
              .eq('tenant_id', tenant.id)
              .is('land_id', null)
              .eq('is_active', true)
              .order('updated_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            
            // Cache to LocalDB for offline
            try {
              if (canonicalSession) {
                await localDB.saveChatSession({
                  id: canonicalSession.id,
                  tenant_id: tenant.id,
                  farmer_id: user.id,
                  land_id: null,
                  session_type: 'general',
                  session_title: 'General Agriculture Chat',
                  is_active: true,
                  metadata: {},
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString()
                });
              }
              for (const msg of allMessages) {
                await localDB.saveChatMessage({
                  id: msg.id,
                  tenant_id: msg.tenant_id,
                  farmer_id: msg.farmer_id,
                  session_id: msg.session_id,
                  role: msg.role,
                  content: msg.content || '',
                  // Context fields
                  land_context: msg.land_context || null,
                  crop_context: msg.crop_context || null,
                  weather_context: msg.weather_context || null,
                  location_context: msg.location_context || null,
                  // Zone information
                  agro_climatic_zone: msg.agro_climatic_zone || null,
                  soil_zone: msg.soil_zone || null,
                  rainfall_zone: msg.rainfall_zone || null,
                  crop_season: msg.crop_season || null,
                  // AI model info
                  ai_model: msg.ai_model,
                  response_time_ms: msg.response_time_ms,
                  tokens_used: msg.tokens_used,
                  // Feedback
                  feedback_rating: msg.feedback_rating,
                  feedback_text: msg.feedback_text,
                  feedback_timestamp: msg.feedback_timestamp,
                  // Attachments
                  attachments: msg.attachments || null,
                  image_urls: msg.image_urls,
                  // Message tracking
                  status: msg.status || 'sent',
                  language: msg.language,
                  message_type: msg.message_type,
                  error_details: msg.error_details || null,
                  // Editing
                  is_edited: msg.is_edited || null,
                  edited_at: msg.edited_at || null,
                  parent_message_id: msg.parent_message_id || null,
                  // Audit fields
                  user_agent: msg.user_agent || null,
                  ip_address: msg.ip_address || null,
                  partition_key: msg.partition_key || null,
                  // Analysis
                  word_count: msg.word_count || null,
                  inferred_intent: msg.inferred_intent,
                  intent_confidence: msg.intent_confidence,
                  // Training fields
                  is_training_candidate: msg.is_training_candidate,
                  human_verified: msg.human_verified,
                  correction_notes: msg.correction_notes,
                  conversation_quality_score: msg.conversation_quality_score,
                  domain_tags: msg.domain_tags,
                  complexity_level: msg.complexity_level,
                  conversation_turn_number: msg.conversation_turn_number,
                  off_topic: msg.off_topic,
                  training_processed: msg.training_processed,
                  preprocessed_content: msg.preprocessed_content,
                  excluded_reason: msg.excluded_reason,
                  agricultural_accuracy: msg.agricultural_accuracy,
                  // Decision brain fields
                  decision_brain_source: msg.decision_brain_source,
                  actions_returned: msg.actions_returned,
                  actions_filtered_out: msg.actions_filtered_out,
                  // Metadata
                  metadata: msg.metadata,
                  // Timestamps
                  created_at: msg.created_at,
                  updated_at: msg.updated_at
                });
              }
              if (import.meta.env.DEV) console.log(`💾 [LocalDB] Cached ${allMessages.length} general messages`);
            } catch (cacheErr) {
              console.warn('Failed to cache messages to LocalDB:', cacheErr);
            }
            
            return { sessionId: canonicalSession?.id || allGeneralSessions[0].id, messages: loadedMessages, fromCache: false };
          }
          
          // Sessions exist but no messages
          return { sessionId: allGeneralSessions[0].id, messages: [], fromCache: false };
        }
      }
      
      // For land-specific chats, use original single-session logic
      let sessionQuery = authClient
        .from('ai_chat_sessions')
        .select('id')
        .eq('farmer_id', user.id)
        .eq('tenant_id', tenant.id)
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(1);
      
      sessionQuery = sessionQuery.eq('land_id', landId);
      
      const { data: existingSession, error: sessionError } = await sessionQuery.maybeSingle();

      if (!sessionError && existingSession) {
        if (import.meta.env.DEV) console.log(`✅ [Supabase] Loaded session for ${sessionKey}:`, existingSession.id);
        
        // Load messages for this session from Supabase
        // CRITICAL FIX: Use authClient with proper headers
        // CRITICAL FIX (2026-01): Fetch MOST RECENT messages first so refresh shows latest conversation
        // CRITICAL: Filter by tenant_id AND farmer_id for multi-tenant isolation
        const { data: previousMessages, error: messagesError } = await authClient
          .from('ai_chat_messages')
          .select('*')
          .eq('session_id', existingSession.id)
          .eq('tenant_id', tenant.id)  // CRITICAL: Tenant isolation
          .eq('farmer_id', user?.id)
          .order('created_at', { ascending: false })
          .limit(200);

        if (!messagesError && previousMessages && previousMessages.length > 0) {
          if (import.meta.env.DEV) console.log(`✅ [Supabase] Loaded ${previousMessages.length} recent messages for ${sessionKey}`);

          // Convert newest-first -> chronological for UI rendering
          const chronologicalMessages = [...previousMessages].reverse();
          
          // CRITICAL FIX: SMART CONTENT-BASED FILTERING
          const filterDisplayableMessages = (msgs: any[]): any[] => {
            return msgs.filter(msg => {
              // Filter 1: Skip empty content messages
              if (!msg.content || msg.content.trim().length === 0) return false;
              
              const content = msg.content.trim();
              
              // Filter 2: Skip ACTUAL system prompts (NOT farmer messages)
              // These are internal prompts sent TO the LLM, not real farmer questions
              const isSystemPrompt = 
                content.startsWith('Based on the ') ||
                content.startsWith('Based on ') && content.includes('provide') ||
                content.startsWith('🧠 DECISION BRAIN OUTPUT') ||
                content.startsWith('🧠') ||
                content.startsWith('[PREVIOUS_RECOMMENDATIONS') ||
                content.startsWith('Analyze this') ||
                content.startsWith('Provide ') ||
                content.includes('DO NOT CHANGE THE FORMAT') ||
                content.includes('DECISION BRAIN OUTPUT');
              
              if (msg.role === 'user' && isSystemPrompt) {
                return false;
              }
              
              // Filter 2b: Drop assistant rows persisted with internal debug provenance
              if (msg.role === 'assistant' && (content.includes('layered_rule_result') || content.includes('OPTION_SELECTED path'))) {
                return false;
              }

              // Filter 3: Skip system acknowledgment messages
              if (content === 'Response generated' || content === 'Processing...') {
                return false;
              }
              
              // Filter 4: Skip minimal decision brain responses (< 20 chars)
              if (msg.role === 'assistant' && msg.decision_brain_source === true && content.length < 20) {
                return false;
              }
              
              // KEEP: All other messages including real farmer questions
              return true;
            });
          };
          
          const filteredMessages = filterDisplayableMessages(chronologicalMessages);
          if (import.meta.env.DEV) console.log(`✅ [Filter] Showing ${filteredMessages.length}/${chronologicalMessages.length} displayable messages`);
          
          const loadedMessages: Message[] = await Promise.all(filteredMessages.map(mapMessageFromDB));

          // CRITICAL FIX: Sync Supabase messages TO LocalDB for offline access
          try {
            // Cache session first
            await localDB.saveChatSession({
              id: existingSession.id,
              tenant_id: tenant.id,
              farmer_id: user.id,
              land_id: landId || null,
              session_type: landId ? 'land_specific' : 'general',
              session_title: landId ? `Land Chat ${landId}` : 'General Agriculture Chat',
              is_active: true,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              metadata: {}
            });
            
            // Cache all messages for offline
            for (const msg of previousMessages) {
              await localDB.saveChatMessage({
                id: msg.id,
                session_id: msg.session_id,
                tenant_id: msg.tenant_id,
                farmer_id: msg.farmer_id,
                role: msg.role,
                content: msg.content,
                land_context: msg.land_context,
                crop_context: msg.crop_context,
                weather_context: msg.weather_context,
                location_context: msg.location_context,
                agro_climatic_zone: msg.agro_climatic_zone,
                soil_zone: msg.soil_zone,
                rainfall_zone: msg.rainfall_zone,
                crop_season: msg.crop_season,
                ai_model: msg.ai_model,
                response_time_ms: msg.response_time_ms,
                tokens_used: msg.tokens_used,
                feedback_rating: msg.feedback_rating,
                feedback_text: msg.feedback_text,
                feedback_timestamp: msg.feedback_timestamp,
                attachments: msg.attachments,
                image_urls: msg.image_urls,
                status: msg.status,
                language: msg.language,
                message_type: msg.message_type,
                error_details: msg.error_details,
                is_edited: msg.is_edited,
                edited_at: msg.edited_at,
                parent_message_id: msg.parent_message_id,
                user_agent: msg.user_agent,
                ip_address: msg.ip_address,
                partition_key: msg.partition_key,
                word_count: msg.word_count,
                inferred_intent: msg.inferred_intent,
                intent_confidence: msg.intent_confidence,
                is_training_candidate: msg.is_training_candidate,
                human_verified: msg.human_verified,
                correction_notes: msg.correction_notes,
                conversation_quality_score: msg.conversation_quality_score,
                domain_tags: msg.domain_tags,
                complexity_level: msg.complexity_level,
                conversation_turn_number: msg.conversation_turn_number,
                off_topic: msg.off_topic,
                training_processed: msg.training_processed,
                preprocessed_content: msg.preprocessed_content,
                excluded_reason: msg.excluded_reason,
                agricultural_accuracy: msg.agricultural_accuracy,
                decision_brain_source: msg.decision_brain_source,
                actions_returned: msg.actions_returned,
                actions_filtered_out: msg.actions_filtered_out,
                metadata: msg.metadata,
                created_at: msg.created_at,
                updated_at: msg.updated_at
              });
            }
            if (import.meta.env.DEV) console.log(`💾 [LocalDB] Cached ${previousMessages.length} messages`);
          } catch (cacheErr) {
            console.warn('Failed to cache messages to LocalDB:', cacheErr);
          }
          
          return { sessionId: existingSession.id, messages: loadedMessages, fromCache: false };
        }
        
        // Session exists but no messages
        return { sessionId: existingSession.id, messages: [], fromCache: false };
      }

      // 2. FALLBACK: Load from LocalDB if Supabase failed (offline mode)
      if (sessionError) {
        console.warn(`[Supabase] Session query error for ${sessionKey}:`, sessionError);
      }
      
      if (import.meta.env.DEV) console.log(`📴 [LocalDB] Trying offline cache for ${sessionKey}`);
      try {
        const localMessages = await localDB.getChatMessages(landId);
        if (localMessages && localMessages.length > 0) {
          const cachedMessages = [...localMessages]
            .sort((a, b) => {
              const dt = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
              if (dt !== 0) return dt;
              return (a.role === 'user' ? 0 : 1) - (b.role === 'user' ? 0 : 1);
            })
            ; // handled with async mapping
          if (import.meta.env.DEV) console.log(`⚡ [LocalDB] Loaded ${cachedMessages.length} cached messages for ${sessionKey}`);
          const mappedCached = await Promise.all(cachedMessages.map(mapMessageFromDB));
          return { sessionId: null, messages: mappedCached, fromCache: true };
        }
      } catch (localErr) {
        console.warn('LocalDB read failed:', localErr);
      }
      
      return { sessionId: null, messages: [], fromCache: false };
    } catch (err) {
      console.error(`Error loading session for ${sessionKey}:`, err);
      return { sessionId: null, messages: [], fromCache: false };
    }
  }, [user?.id, tenant?.id]);

  // CRITICAL FIX (Phase 1): Fetch lands on mount - MERGE instead of overwrite
  useEffect(() => {
    async function fetchLands() {
      try {
        const fetchedLands = await landsApi.fetchLands();
        setLands(fetchedLands);
        
        // CRITICAL: MERGE new land keys into existing messages, don't overwrite
        setMessages(prev => {
          const merged = { ...prev };
          // Ensure general exists
          if (!merged.general) merged.general = [];
          // Add empty arrays only for NEW lands (don't overwrite existing)
          fetchedLands.forEach(land => {
            if (!merged[land.id]) {
              merged[land.id] = [];
            }
          });
          return merged;
        });
      } catch (error) {
        console.error('Error fetching lands:', error);
      }
    }
    
    if (user?.id && tenant?.id) {
      fetchLands();
    }
  }, [user?.id, tenant?.id]);

  // ═══════════════════════════════════════════════════════════════════════════
  // ⚡ CACHE-FIRST SESSION LOADING - WhatsApp-like Instant Experience
  // Shows cached messages INSTANTLY, then syncs in background
  // ═══════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    async function loadSession() {
      if (!user?.id || !tenant?.id) return;
      
      const landId = activeTab !== 'general' ? activeTab : null;
      const sessionKey = landId || 'general';
      
      // Skip if already loaded
      if (loadedSessionIds.has(sessionKey)) return;
      
      // ⚡ PHASE 1: DON'T show loading for cache-first loads
      // Only show loading if we have no cached data
      
      // CRITICAL FIX (2026-01-14): Ensure tenantIsolationService has userId before querying
      const { tenantIsolationService } = await import('@/services/tenantIsolationService');
      tenantIsolationService.setUserId(user.id);
      
      // Ensure localDB is initialized for current tenant
      await localDB.initialize();
      
      const cachedMessages = await localDB.getChatMessages(landId, user.id);
      const hasCache = cachedMessages && cachedMessages.length > 0;
      
      console.log(`🔍 [Session Load] Checking cache for ${sessionKey}:`, {
        hasCache,
        messageCount: cachedMessages?.length || 0,
        userId: user.id
      });
      
      if (!hasCache) {
        // No cache - need to show loading
        setIsLoadingHistory(true);
      }
      
      try {
        const { sessionId, messages: loadedMsgs, fromCache } = await loadLandSession(landId);
        
        if (sessionId) {
          setSessionIds(prev => ({ ...prev, [sessionKey]: sessionId }));
        }
        
        if (loadedMsgs.length > 0) {
          setMessages(prev => ({
            ...prev,
            [sessionKey]: loadedMsgs
          }));
          // Track that this tab has had messages (prevents welcome card flash)
          setHasEverHadMessages(prev => ({ ...prev, [sessionKey]: true }));
        }
        
        setLoadedSessionIds(prev => new Set([...prev, sessionKey]));
        
        // Log cache performance
        if (fromCache) {
          console.log(`⚡ [Performance] Instant load from cache for ${sessionKey}`);
        }
      } catch (error) {
        console.error('Error loading session:', error);
      } finally {
        setIsLoadingHistory(false);
      }
    }
    
    loadSession();
  }, [activeTab, user?.id, tenant?.id, loadLandSession]);

  // CRITICAL FIX (Phase 3): Get or create session ID - REUSE existing before creating
  const getCurrentSessionId = useCallback(async (): Promise<string> => {
    const sessionKey = activeTab !== 'general' ? activeTab : 'general';
    
    if (sessionIds[sessionKey]) {
      return sessionIds[sessionKey];
    }
    
    const landId = activeTab !== 'general' ? activeTab : null;
    const authClient = supabaseWithAuth(user?.id || '', tenant?.id || '');
    
    // PHASE 3: First, try to find an existing active session (prevents duplicates)
    let existingQuery = authClient
      .from('ai_chat_sessions')
      .select('id')
      .eq('farmer_id', user?.id)
      .eq('tenant_id', tenant?.id)
      .eq('is_active', true)
      .order('updated_at', { ascending: false })
      .limit(1);
    
    if (landId === null) {
      existingQuery = existingQuery.is('land_id', null);
    } else {
      existingQuery = existingQuery.eq('land_id', landId);
    }
    
    const { data: existingSession, error: findError } = await existingQuery.maybeSingle();
    
    if (!findError && existingSession) {
      if (import.meta.env.DEV) console.log(`♻️ [Session] Reusing existing session for ${sessionKey}:`, existingSession.id);
      setSessionIds(prev => ({ ...prev, [sessionKey]: existingSession.id }));
      return existingSession.id;
    }
    
    // No existing session found, create new one
    if (import.meta.env.DEV) console.log(`🆕 [Session] Creating new session for ${sessionKey}`);
    const { data: newSession, error } = await authClient
      .from('ai_chat_sessions')
      .insert({
        tenant_id: tenant?.id,
        farmer_id: user?.id,
        land_id: landId,
        session_type: landId ? 'land_specific' : 'general',
        session_title: landId ? `Land Chat` : 'General Agriculture Chat',
        is_active: true,
        metadata: { language, source: 'orchestrator_v2' }
      })
      .select('id')
      .single();
    
    if (error || !newSession) {
      console.error('Failed to create session:', error);
      return crypto.randomUUID();
    }
    
    setSessionIds(prev => ({ ...prev, [sessionKey]: newSession.id }));
    return newSession.id;
  }, [activeTab, sessionIds, tenant?.id, user?.id, language]);

  // ═══════════════════════════════════════════════════════════════════════
  // 🤖 UNIFIED SEND MESSAGE - ALL queries go to 9-Agent Orchestrator
  // ⚡ OPTIMISTIC UPDATES - Show message instantly before server confirms
  // ═══════════════════════════════════════════════════════════════════════
  const sendMessage = async (text?: string, quickAction?: string, overrideGeneralLandId?: string | null, photoDiagnosisId?: string | null) => {
    const messageText = text || inputValue.trim();
    const finalMessage = quickAction ? `${quickAction}: ${messageText}` : messageText;
    
    // Check for image attachments
    const imageFiles = attachedFiles.filter(f => f.type.startsWith('image/'));
    // 2026-09-23: attached photos open the central capture tool, which stores
    // them as land evidence and returns a diagnosis for the brain turn.
    if (imageFiles.length > 0 && !photoDiagnosisId) {
      setPhotoToolFiles(imageFiles);
      setAttachedFiles([]);
      setShowPhotoTool(true);
      return;
    }
    
    if (!finalMessage && !quickAction && attachedFiles.length === 0 && !photoDiagnosisId) return;

    // ─── GENERAL-CHAT land context gate ───────────────────────────────────
    // Only open the picker on the FIRST send of a fresh General session.
    // When the picker resolves, it re-invokes sendMessage with an explicit
    // `overrideGeneralLandId` so we never depend on not-yet-committed React state.
    if (
      activeTab === 'general' &&
      overrideGeneralLandId === undefined &&
      generalLandId === undefined &&
      finalMessage &&
      (lands?.length || 0) > 0
    ) {
      pendingGeneralSendRef.current = finalMessage;
      setShowGeneralLandPicker(true);
      return;
    }

    // ─── Subscription quota gate ──────────────────────────────────────────
    // Block sends when farmer is over their daily AI-chat quota or when the
    // tenant has disabled the AI Chat feature. Server-side enforcement in
    // `ai-agriculture-chat` is the authoritative check; this is a fast UX guard.
    // Only block on a CONFIRMED reason. If the entitlement check failed or
    // returned no data (reason null / feature_unknown), let the server decide
    // instead of wrongly telling the farmer their chats are over.
    if (
      !aiChatEntitlement.allowed &&
      (aiChatEntitlement.reason === 'feature_disabled' ||
        aiChatEntitlement.reason === 'quota_exceeded')
    ) {
      const reason = aiChatEntitlement.reason;
      toast({
        title: reason === 'feature_disabled'
          ? t('chat.quota.tenant_disabled_title', 'AI Chat unavailable')
          : t('chat.quota.exceeded_title', "Today's chats are over"),
        description: reason === 'feature_disabled'
          ? t('chat.quota.tenant_disabled_body', 'AI Chat is not enabled for your organisation.')
          : t('chat.quota.exceeded_body_short', 'New chats unlock automatically at midnight.'),
        variant: 'destructive',
      });
      return;
    }
    
    // ⚡ OPTIMISTIC UPDATE: Generate temp ID and show message INSTANTLY
    const tempId = `temp_${Date.now()}`;
    const userMessageId = crypto.randomUUID();
    const userMessage: Message = {
      id: userMessageId,
      tempId, // Track for replacement after server confirms
      role: 'user',
      content: finalMessage || (photoDiagnosisId ? '📷' : ''),
      timestamp: new Date(),
      status: 'sending' // ⚡ Show as "sending" initially
    };
    
    // ⚡ INSTANT: Add message to UI immediately
    setMessages(prev => ({
      ...prev,
      [activeTab]: [...(prev[activeTab] || []), userMessage]
    }));
    
    setInputValue('');
    setAttachedFiles([]);
    setIsLoading(true);
    
    // The thinking line shows its own translated words (chat.thinking) when this is empty.
    setLoadingMessage('');
    // Opened now so the channel is listening by the time the question reaches the server.
    const stepsChannelId = workingSteps.begin(activeTab);
    
    try {
      const sessionId = await getCurrentSessionId();

      // On the General tab the farmer may have attached a land via the picker.
      // Resolve the effective land for context (but NOT for orchestrator routing —
      // general-mode goes through the direct-LLM short-circuit on the server).
      const isGeneralTab = activeTab === 'general';
      const resolvedGeneralLandId = overrideGeneralLandId !== undefined
        ? overrideGeneralLandId
        : (typeof generalLandId === 'string' ? generalLandId : null);
      const effectiveLandId = isGeneralTab ? resolvedGeneralLandId : activeTab;
      const landId = isGeneralTab ? undefined : effectiveLandId;
      const land = effectiveLandId ? lands.find(l => l.id === effectiveLandId) : null;

      console.log('🤖 [Chat] Sending message', { mode: isGeneralTab ? 'general' : 'land_specific', land: land?.name || 'none' });

      // Build land context for orchestrator - CRITICAL: Include crop_schedule data for accurate stage calculation
      // Find active crop schedule for this land
      const activeSchedule = land?.crop_schedules?.find((s: any) => s.status === 'active') || 
                             land?.active_schedule || 
                             null;
      
      const landContext = land ? {
        land_id: land.id,
        land_name: land.name,
        crop_name: land.current_crop || land.crop_name || activeSchedule?.crop_name,
        crop_code: land.crop_code || activeSchedule?.crop_code,
        previous_crop: land.previous_crop,
        area_hectares: land.area_hectares,
        farming_mode: land.farming_mode,
        irrigation_type: land.irrigation_type,
        // CRITICAL: sowing_date for accurate growth stage calculation
        sowing_date: land.sowing_date || activeSchedule?.sowing_date || activeSchedule?.started_at,
        growth_stage: land.growth_stage || activeSchedule?.current_stage,
        days_since_sowing: land.days_since_sowing || activeSchedule?.days_since_sowing,
        expected_harvest_date: land.expected_harvest_date || activeSchedule?.expected_harvest_date,
        crop_variety: land.crop_variety || activeSchedule?.variety,
        // Include soil, NDVI, weather data
        soil_data: land.soil_data || land.soil_health,
        ndvi_data: land.ndvi_data || land.ndvi,
        weather_data: land.weather_data,
        location: land.location || { state: land.state, district: land.district },
        // Include center coordinates for weather fetching
        center_lat: land.center_lat,
        center_lon: land.center_lon
      } : null;

      
      // ═══════════════════════════════════════════════════════════════════════
      // CRITICAL FIX: Deduplicate conversation history to prevent repeated messages
      // The logs showed 9 identical user messages being sent to backend
      // ═══════════════════════════════════════════════════════════════════════
      const rawHistory = (messages[activeTab] || []).slice(-10);
      
      // Deduplicate: Remove consecutive identical messages
      const deduplicatedHistory: typeof rawHistory = [];
      for (const msg of rawHistory) {
        const lastMsg = deduplicatedHistory[deduplicatedHistory.length - 1];
        // Skip if same role and same content as previous message
        if (lastMsg && lastMsg.role === msg.role && lastMsg.content === msg.content) {
          console.log('[Chat] Skipping duplicate message:', msg.content.substring(0, 50));
          continue;
        }
        deduplicatedHistory.push(msg);
      }
      
      // Take last 6 unique messages for context.
      // For General tab, strip any prior symbolic-clarification/orchestrator turns
      // so the direct-LLM senior-agronomist is not biased by past decision-brain output.
      let conversationHistory = deduplicatedHistory.slice(-6).map(m => ({
        role: m.role,
        content: m.content,
        _orch: (m as any).orchestratorType,
        _clar: !!(m as any).clarificationOptions,
      }));

      if (isGeneralTab) {
        conversationHistory = conversationHistory.filter(m => {
          if (m.role !== 'assistant') return true;
          if (m._clar) return false;
          if (m._orch && m._orch !== 'DECISION_PROVIDED') return false;
          return true;
        });
      }

      const cleanHistory = conversationHistory.map(m => ({ role: m.role, content: m.content }));
      
      // Server-verified session token (client.ts, key 'ks_session_token'). The old
      // 'app_session_token' key is never written, so chat sent an empty token and
      // the F-SEC-1 session guard answered 401 SESSION_REQUIRED.
      const sessionToken = getSessionToken() || '';
      
      // CRITICAL: If this send originated from a proactive alert, attach the
      // alert's Decision-Brain payload so the orchestrator narrates from
      // authoritative facts instead of re-diagnosing from the seeded question.
      // Consume-once: clear after attaching so subsequent turns are not biased.
      // Skip entirely on the General tab — proactive alerts belong to land-specific chat.
      const proactiveAlertPayload = isGeneralTab ? null : proactiveAlertRef.current[activeTab];
      if (proactiveAlertPayload) {
        delete proactiveAlertRef.current[activeTab];
        console.log('[chat] Attaching proactive alert to outgoing message:', proactiveAlertPayload.id);
      }
      
      // ═══════════════════════════════════════════════════════════════════════
      // 🤖 ROUTING (by edge-function name — single source of truth):
      //   - General tab → `ai-general-chat`     (direct LLM, senior agronomist)
      //   - Land tab    → `ai-agriculture-chat` (9-agent symbolic brain)
      // ═══════════════════════════════════════════════════════════════════════
      const fnName = isGeneralTab ? 'ai-general-chat' : 'ai-agriculture-chat';
      const invokeBody: Record<string, any> = {
        messages: [...cleanHistory, { role: 'user', content: finalMessage }],
        sessionId,
        landId,
        language,
      };
      if (!isGeneralTab && photoDiagnosisId) {
        invokeBody.photoDiagnosisId = photoDiagnosisId;
      }
      if (isGeneralTab) {
        invokeBody.landContext = landContext ?? null;
        // FIX F4 (RAG audit 2026-09-04): send the farmer's state so General-chat
        // retrieval can scope documents by region (rag_search_* p_states). Prefer
        // the selected land's state, else the farmer profile state. The edge
        // function accepts either a 2-letter code or a full state name; it further
        // falls back to the farmer's land region when this is absent.
        invokeBody.stateCode = land?.state || user?.state || undefined;
      } else {
        invokeBody.metadata = {
          tenantId: tenant?.id,
          farmerId: user?.id,
          landContext,
          source: 'orchestrator_v2',
          proactiveAlert: proactiveAlertPayload || undefined,
        };
      }
      invokeBody.progressChannel = stepsChannelId;
      const { data, error } = await supabase.functions.invoke(fnName, {
        body: invokeBody,
        headers: {
          'x-tenant-id': tenant?.id || '',
          'x-farmer-id': user?.id || '',
          'x-session-token': sessionToken,
        }
      });
      
      if (error) {
        console.error('❌ Orchestrator Error:', error);
        throw new Error(error.message || 'AI request failed');
      }
      
      // CRITICAL FIX: Handle both response and empty response cases gracefully
      if (!data) {
        console.error('❌ No data from orchestrator');
        throw new Error('Invalid response from AI');
      }
      
      // Allow responses even if response field is empty - use fallback
      const responseText = data.response || 
        (language === 'mr' ? 'माझ्याकडे या क्षणी पूर्ण माहिती नाही. कृपया अधिक तपशील द्या.' :
         language === 'hi' ? 'मेरे पास इस समय पूरी जानकारी नहीं है। कृपया अधिक विवरण दें।' :
         'I need more information to help you. Please provide more details.');
      
      console.log('✅ [Orchestrator] Response received:', data.metadata?.type || 'DECISION_PROVIDED');
      console.log('🔍 [Trace ID]:', data.metadata?.trace_id || 'none');

      // Farming-mode badge state comes from the backend metadata only.
      if (data.metadata?.farming_mode) {
        setFarmingMode(data.metadata.farming_mode as FarmingMode);
      }
      
      // PHASE 5: Server already persists messages, so we DON'T save user message here
      // This eliminates duplicate message persistence and makes server the single writer
      
      // Create AI response message - use responseText which has fallback
      const aiMessageId = crypto.randomUUID();
      
      // ═══════════════════════════════════════════════════════════════════════════
      // GENERAL-TAB direct-LLM responses must render as plain text — never as
      // symbolic clarification cards or Decision-Brain UI. This is the visual
      // guarantee that General chat is treated differently from land-specific.
      // ═══════════════════════════════════════════════════════════════════════════
      const isGeneralResponse =
        isGeneralTab ||
        data.metadata?.orchestrator_type === 'GENERAL_LLM_DIRECT' ||
        data.metadata?.chat_mode === 'general_llm_v1' ||
        data.metadata?.type === 'general_chat';

      const isClarification = !isGeneralResponse && (
        data.metadata?.type === 'clarification' ||
        data.metadata?.orchestrator_type === 'CLARIFICATION_QUESTION'
      );

      // One-time organic-preference chip (backend sends it only when the farmer
      // has no saved farming_preference and a real advisory was produced).
      const preferencePrompt = data.metadata?.preference_prompt;

      const clarificationOptions = isClarification && data.metadata?.options?.length ? {
        question: responseText,
        options: data.metadata.options.map((o: any) => ({
          label: typeof o === 'string' ? o : o.label,
          value: typeof o === 'string' ? o : (o.value || o.label),
          description: typeof o === 'object' ? o.description : undefined,
          observation_key: typeof o === 'object' ? (o.observation_key || o.value) : undefined,
          reference_photo: typeof o === 'object' ? o.reference_photo : undefined
        })),
        selectionType: (data.metadata?.selectionType || 'SINGLE_CHOICE') as 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
      } : (preferencePrompt?.options?.length ? {
        question: preferencePrompt.question,
        options: preferencePrompt.options.map((o: any) => ({ label: o.label, value: o.value })),
        selectionType: 'SINGLE_CHOICE' as const
      } : undefined);

      // The list the server stored with the answer wins; else the steps seen live for this question.
      const seenSteps = workingSteps.end();
      const storedSteps = cleanWorkingSteps(data?.metadata?.working_steps);
      const answerSteps = storedSteps.length ? storedSteps : seenSteps;

      const aiMessage: Message = {
        id: aiMessageId,
        role: 'assistant',
        content: responseText,
        advisorCard: (data?.metadata?.advisor_card ?? undefined) as any, // 2026-09-11 live path (Lovable issue 1)
        workingSteps: answerSteps.length ? answerSteps : undefined,
        timestamp: new Date(),
        messageType: isGeneralResponse ? 'text' : 'orchestrator',
        orchestratorType: isGeneralResponse
          ? 'DECISION_PROVIDED'
          : (isClarification ? 'CLARIFICATION_QUESTION'
            : (data.metadata?.orchestrator_type || 'DECISION_PROVIDED')),
        traceId: data.metadata?.trace_id,
        dataAudit: isGeneralResponse ? undefined : data.dataAudit,
        citations: isGeneralResponse ? (data.metadata?.citations || undefined) : undefined,
        clarificationOptions: isGeneralResponse ? undefined : clarificationOptions,
        structuredAdvisory: isGeneralResponse ? undefined : (data.structured_advisory || undefined),
        analytics: {
          responseTime: data.responseTime,
          queryComplexity: isGeneralResponse ? 'general_llm' : 'orchestrator'
        }
      };
      
      // ⚡ OPTIMISTIC UPDATE: Mark user message as 'sent' on success
      setMessages(prev => ({
        ...prev,
        [activeTab]: prev[activeTab]?.map(m => 
          m.id === userMessageId ? { ...m, status: 'sent' as MessageStatus } : m
        ) || []
      }));
      
      // Add AI response
      setMessages(prev => ({
        ...prev,
        [activeTab]: [...(prev[activeTab] || []), aiMessage]
      }));
      
      // ═══════════════════════════════════════════════════════════════════════
      // CRITICAL FIX: Save BOTH user message AND AI response to LocalDB
      // Previously: Only user message was saved, AI response was lost on refresh
      // ═══════════════════════════════════════════════════════════════════════
      chatSyncService.batchSaveMessages([
        // User message
        {
          id: userMessageId,
          session_id: sessionId,
          tenant_id: tenant?.id,
          farmer_id: user?.id,
          role: 'user',
          content: finalMessage,
          created_at: new Date().toISOString(),
          status: 'sent'
        },
        // AI response - CRITICAL: This was missing before!
        {
          id: aiMessageId,
          session_id: sessionId,
          tenant_id: tenant?.id,
          farmer_id: user?.id,
          role: 'assistant',
          content: responseText,
          advisorCard: (data?.metadata?.advisor_card ?? undefined) as any,
          created_at: new Date().toISOString(),
          status: 'sent',
          metadata: {
            orchestrator_type: isClarification ? 'CLARIFICATION_QUESTION' : 
                              (data.metadata?.orchestrator_type || 'DECISION_PROVIDED'),
            trace_id: data.metadata?.trace_id,
            citations: isGeneralResponse ? (data.metadata?.citations || null) : null,
            clarification_options: clarificationOptions,
            // 2026-09-17 — localDB keeps only metadata (not the top-level advisorCard); the cache-first reload
            // rebuilds the card from metadata.advisor_card, same as the server row
            advisor_card: data?.metadata?.advisor_card ?? null,
            working_steps: answerSteps.length ? answerSteps : null
          }
        }
      ]);
      
      // Set quick replies from orchestrator
      if (data.quickReplies && data.quickReplies.length > 0) {
        setDynamicQuickReplies(prev => ({
          ...prev,
          [activeTab]: data.quickReplies
        }));
      }
      
    } catch (err) {
      console.error('Send message error:', err);
      toast({
        title: t('error.title'),
        description: err instanceof Error ? err.message : 'Failed to send message',
        variant: 'destructive'
      });
      
      // ⚡ OPTIMISTIC UPDATE: Mark message as 'failed' instead of removing
      setMessages(prev => ({
        ...prev,
        [activeTab]: prev[activeTab]?.map(m => 
          m.id === userMessageId ? { ...m, status: 'failed' as MessageStatus } : m
        ) || []
      }));
      
      // Queue for retry
      chatSyncService.queueForRetry({
        id: userMessageId,
        role: 'user',
        content: finalMessage || '',
        status: 'failed',
        timestamp: new Date(),
        landId: activeTab !== 'general' ? activeTab : null,
        sessionId: sessionIds[activeTab] || ''
      });
    } finally {
      workingSteps.end();
      setIsLoading(false);
      setLoadingMessage('');
      // Optimistically bump local quota counter; server-side commit is authoritative.
      bumpUsage('ai_chat', 1);
      // Soft-refresh entitlements after a short delay so reset times stay accurate.
      setTimeout(() => refreshEntitlements(), 1500);
    }
  };

  // Handle clarification option selection (Decision Brain UI)
  // ═══════════════════════════════════════════════════════════════════════════
  // CRITICAL FIX: Send structured selection with observation_key for rule engine
  // Previously: Sent plain text labels (e.g., "मातीचे बोगद") 
  // Now: Sends observation keys (e.g., "MUD_TUBES_PRESENT") for proper re-evaluation
  // ═══════════════════════════════════════════════════════════════════════════
  const handleClarificationSelect = useCallback((selectedOptions: string[]) => {
    if (selectedOptions.length === 0) return;

    // Build the message (some UIs already embed [obs_keys:...])
    const message = selectedOptions.length === 1 
      ? selectedOptions[0]
      : selectedOptions.join(', ');

    const hasEmbeddedObsKeys = /\[obs_keys:[^\]]+\]/.test(message);

    // If already embedded, send as-is to avoid double nesting like:
    // "... [obs_keys:X] [obs_keys:... [obs_keys:X]]"
    if (hasEmbeddedObsKeys) {
      console.log('🔘 [ClarificationSelect] Sending embedded selection as-is');
      sendMessage(message);
      return;
    }

    // Otherwise, map labels back to observation_keys from the last AI clarification message
    const currentMessages = messages[activeTab] || [];
    const lastAIMessage = [...currentMessages].reverse().find(m => m.role === 'assistant' && m.clarificationOptions);

    const selectedObservationKeys: string[] = [];
    if (lastAIMessage?.clarificationOptions?.options) {
      for (const selected of selectedOptions) {
        const matchingOption = lastAIMessage.clarificationOptions.options.find(
          (opt: any) => opt.label === selected || opt.value === selected
        );
        // Farming-preference chip: send the raw preference key, no obs_keys wrapper.
        if (typeof matchingOption?.value === 'string' && matchingOption.value.startsWith('preference.')) {
          sendMessage(matchingOption.value);
          return;
        }
        if (matchingOption?.observation_key) {
          selectedObservationKeys.push(matchingOption.observation_key);
        } else if (matchingOption?.value) {
          selectedObservationKeys.push(matchingOption.value);
        }
      }
    }

    console.log('🔘 [ClarificationSelect] Selected:', {
      labels: selectedOptions,
      observationKeys: selectedObservationKeys,
      hasStructuredOptions: !!lastAIMessage?.clarificationOptions?.options,
      embeddedInLabel: false
    });

    sendMessage(`${message} [obs_keys:${selectedObservationKeys.join(',')}]`);
  }, [sendMessage, messages, activeTab]);

  const handleSuggestionSelect = async (messageId: string, type: 'organic' | 'fertilizer' | 'pesticide' | 'hybrid') => {
    if (!user?.id || !tenant?.id) return;
    
    setIsLoadingSuggestion(true);
    
    try {
      const sessionId = await getCurrentSessionId();
      const landId = activeTab !== 'general' ? activeTab : undefined;
      const land = landId ? lands.find(l => l.id === landId) : null;
      
      // Find the message with analysis result
      const originalMessage = messages[activeTab]?.find(m => m.id === messageId);
      if (!originalMessage?.analysisResult) {
        throw new Error('Analysis result not found');
      }
      
      console.log('🤖 [Orchestrator] Generating targeted solution:', type);
      
      // Send to orchestrator with suggestion type context
      // Server-verified session token (client.ts, key 'ks_session_token'). The old
      // 'app_session_token' key is never written, so chat sent an empty token and
      // the F-SEC-1 session guard answered 401 SESSION_REQUIRED.
      const sessionToken = getSessionToken() || '';
      
      const { data, error } = await supabase.functions.invoke('ai-agriculture-chat', {
        body: {
          messages: [{ 
            role: 'user', 
            content: `Based on the crop analysis, provide ${type} recommendations for: ${originalMessage.analysisResult.diagnosis?.summary || 'crop health improvement'}` 
          }],
          sessionId,
          landId,
          language,
          metadata: {
            tenantId: tenant.id,
            farmerId: user.id,
            suggestionType: type,
            analysisResult: originalMessage.analysisResult,
            landContext: land ? { land_id: land.id, crop_name: land.current_crop } : null
          }
        },
        headers: {
          'x-tenant-id': tenant.id,
          'x-farmer-id': user.id,
          'x-session-token': sessionToken
        }
      });
      
      if (error) throw error;
      
      // Update original message to remove selector
      setMessages(prev => ({
        ...prev,
        [activeTab]: prev[activeTab]?.map(m => 
          m.id === messageId 
            ? { ...m, awaitingSuggestionSelection: false, suggestionType: type }
            : m
        ) || []
      }));
      
      // Create new targeted solution message
      const aiMessageId = crypto.randomUUID();
      const aiMessage: Message = {
        id: aiMessageId,
        role: 'assistant',
        content: data?.response || 'Recommendations generated',
        timestamp: new Date(),
        messageType: 'targeted_solution',
        suggestionType: type,
        orchestratorType: 'DECISION_PROVIDED',
        analytics: {
          responseTime: data?.responseTime,
          queryComplexity: 'orchestrator_targeted'
        }
      };
      
      setMessages(prev => ({
        ...prev,
        [activeTab]: [...(prev[activeTab] || []), aiMessage]
      }));
      
      // Save to database - use authClient
      const insertClient = supabaseWithAuth(user.id, tenant.id);
      await insertClient.from('ai_chat_messages').insert({
        id: aiMessageId,
        session_id: sessionId,
        tenant_id: tenant.id,
        farmer_id: user.id,
        role: 'assistant',
        content: data?.response || '',
        message_type: 'targeted_solution',
        ai_model: 'orchestrator_v2',
        response_time_ms: data?.responseTime,
        metadata: {
          suggestion_type: type,
          source: 'orchestrator_v2'
        },
        language,
        status: 'sent'
      });
      
      // Set quick replies
      if (data?.quickReplies?.length > 0) {
        setDynamicQuickReplies(prev => ({
          ...prev,
          [activeTab]: data.quickReplies
        }));
      }
      
    } catch (err) {
      console.error('Suggestion selection error:', err);
      toast({
        title: t('error.title'),
        description: err instanceof Error ? err.message : 'Failed to generate recommendations',
        variant: 'destructive'
      });
    } finally {
      setIsLoadingSuggestion(false);
    }
  };

  // Utility functions
  const handleCopyMessage = async (messageId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessageId(messageId);
      setTimeout(() => setCopiedMessageId(null), 2000);
      toast({ title: t('common.copied') });
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  const handleFeedback = async (messageId: string, isLike: boolean) => {
    setMessages(prev => ({
      ...prev,
      [activeTab]: prev[activeTab]?.map(msg => 
        msg.id === messageId 
          ? { ...msg, feedback: isLike ? 'like' : 'dislike' }
          : msg
      ) || []
    }));
    
    // CRITICAL FIX: Use authClient with tenant/farmer isolation for feedback updates
    const authClient = supabaseWithAuth(user?.id || '', tenant?.id || '');
    await authClient
      .from('ai_chat_messages')
      .update({ 
        feedback_rating: isLike ? 5 : 1,
        feedback_timestamp: new Date().toISOString()
      })
      .eq('id', messageId)
      .eq('tenant_id', tenant?.id)  // CRITICAL: Tenant isolation
      .eq('farmer_id', user?.id);   // CRITICAL: Farmer isolation
  };

  const handleShare = async (content: string) => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Farm AI Advice',
          text: content
        });
      } else {
        await navigator.clipboard.writeText(content);
        toast({ title: t('common.copied') });
      }
    } catch (err) {
      console.error('Share failed:', err);
    }
  };

  const handlePlayMessage = async (messageId: string, content: string) => {
    if (playingMessageId === messageId) {
      stopSpeaking();
      setPlayingMessageId(null);
      return;
    }
    
    setPlayingMessageId(messageId);
    await speak(content);
    setPlayingMessageId(null);
  };

  // Send the spoken question once its land is open and that land's history has loaded.
  useEffect(() => {
    if (!pendingVoiceAsk || isLoadingHistory || isLoading) return;
    if (activeTab !== pendingVoiceAsk.tab) return;
    const { text } = pendingVoiceAsk;
    setPendingVoiceAsk(null);
    speakNextReplyRef.current = true;
    void sendMessage(text);
    // sendMessage reads the current tab and session from state; the conditions above are what make it safe to call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingVoiceAsk, activeTab, isLoadingHistory, isLoading]);

  // The answer to a spoken question is read aloud, with the same reader the speaker button uses.
  useEffect(() => {
    if (!speakNextReplyRef.current || isLoading) return;
    const list = messages[activeTab] || [];
    const last = list[list.length - 1];
    if (!last || last.role !== 'assistant' || !last.content) return;
    speakNextReplyRef.current = false;
    void handlePlayMessage(last.id, last.content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, activeTab, isLoading]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const startListening = () => {
    originalStartListening();
  };

  // Early return if tenant/user not ready
  if (isTenantLoading || !tenant || !user) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const currentMessages = messages[activeTab] || [];
  const currentLand = activeTab !== 'general' ? lands.find(l => l.id === activeTab) : null;
  const quickReplies = dynamicQuickReplies[activeTab] || [];

  // What the header says about the land in view. Crop and stage come from the
  // same land context the welcome panel uses (already prefetched on tab select).
  const landCropText = currentLand
    ? (typeof currentLand.current_crop === 'string'
        ? cropNameOf(currentLand.current_crop, currentLand.current_crop_id)
        : currentLand.current_crop?.name) || landContext.activeCrop?.crop_name || null
    : null;
  const landStageText = currentLand ? formatResolvedStage(landContext.phenology, t as (key: string, opts?: unknown) => string) : null;
  const headerLine = currentLand
    ? [landCropText, landStageText].filter(Boolean).join(' · ') || t('chat.title', 'Farm AI')
    : t('chat.title', 'Farm AI');
  const showWelcome = !isLoadingHistory && currentMessages.length === 0 && !hasEverHadMessages[activeTab];

  return (
    <div className="fixed inset-0 flex flex-col min-h-0 bg-background">
      {/* Camera Modal */}
      {user?.id && tenant?.id && (
        <CropPhotoCapture
          isOpen={showPhotoTool}
          onClose={() => { setShowPhotoTool(false); setPhotoToolFiles([]); }}
          purpose="chat_question"
          farmerId={user.id}
          tenantId={tenant.id}
          landId={activeTab !== 'general' ? activeTab : undefined}
          lands={(lands || []).map((l: { id: string; name: string }) => ({ id: l.id, name: l.name }))}
          sessionId={activeTab !== 'general' ? sessionIds[activeTab] : undefined}
          initialFiles={photoToolFiles}
          onDiagnosed={activeTab !== 'general'
            ? (r) => { void sendMessage(r.farmerText, undefined, undefined, r.diagnosisId); }
            : undefined}
        />
      )}

      {/* General-tab Land Context Picker */}
      <GeneralChatLandPicker
        open={showGeneralLandPicker}
        lands={lands as any}
        onClose={() => {
          setShowGeneralLandPicker(false);
          pendingGeneralSendRef.current = null;
        }}
        onPick={(picked) => {
          setGeneralLandId(picked);
          setShowGeneralLandPicker(false);
          const queued = pendingGeneralSendRef.current;
          pendingGeneralSendRef.current = null;
          if (queued) {
            // Pass the picked id explicitly — do NOT rely on React state having
            // committed yet, which previously caused the picker to re-open.
            setTimeout(() => { void sendMessage(queued, undefined, picked); }, 0);
          }
        }}
      />


      {/* Header: the land this conversation is about, then the row to change land */}
      <header className="lf-sky-band z-50 flex-shrink-0 border-b border-border" style={{ paddingTop: 'var(--safe-top)' }}>
        <div className="flex items-center gap-1 px-[var(--lf-gut)] pt-2">
          <button
            type="button"
            onClick={() => navigate('/app/home')}
            aria-label={t('common.back')}
            className="lf-round -ms-2 shrink-0 text-foreground active:bg-background"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden />
          </button>

          <button
            type="button"
            disabled={!currentLand}
            aria-expanded={currentLand ? showLandContext || showWelcome : undefined}
            aria-label={currentLand ? t('chat.aboutLand') : undefined}
            onClick={() => {
              setShowLandContext((open) => !open);
              scrollAreaRef.current?.scrollTo({ top: 0 });
            }}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-1 text-start"
          >
            <span className="relative shrink-0">
              <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-[32%] bg-background text-primary ring-1 ring-inset ring-border">
                {currentLand ? (
                  <CropImage thumbOnly
                    cropId={currentLand.current_crop_id}
                    cropName={typeof currentLand.current_crop === 'string' ? currentLand.current_crop : (currentLand.name || '')}
                    fallbackIcon={currentLand.current_crop?.icon || '🌾'}
                    className="h-11 w-11 object-cover"
                  />
                ) : (
                  <Sparkles className="h-5 w-5" aria-hidden />
                )}
              </span>
              <span
                className={cn(
                  'absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-background',
                  isOnline ? 'bg-success' : 'bg-warning'
                )}
                aria-hidden
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="lf-lab block truncate text-foreground">
                {currentLand ? (currentLand.name || t('home.unnamed_land')) : t('chat.tabs.general', 'General')}
              </span>
              <span className="lf-cap block truncate text-muted-foreground">
                {headerLine}
                {!isOnline && <> · {t('common.offline', 'Offline')}</>}
              </span>
            </span>
            {currentLand && (
              <ChevronDown
                className={cn('h-5 w-5 shrink-0 text-muted-foreground', (showLandContext || showWelcome) && 'rotate-180')}
                aria-hidden
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            aria-label={t('common.search')}
            aria-pressed={isSearchOpen}
            className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full', isSearchOpen ? 'bg-primary/15 text-primary' : 'text-foreground active:bg-background')}
          >
            <Search className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            aria-label={t('common.refresh')}
            className="-me-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground active:bg-background"
          >
            <RefreshCw className={cn('h-5 w-5', isRefreshing && 'animate-spin text-primary')} aria-hidden />
          </button>
        </div>

        {/* Search */}
        {isSearchOpen && (
          <div className="px-[var(--lf-gut)] pt-2">
            <div className="relative">
              <Search className="absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                placeholder={t('chat.searchMessages', 'Search...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-12 rounded-full bg-background ps-12 pe-12 text-base"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('living.stop')}
                  className="absolute end-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-muted-foreground"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Whose conversation: one pill per land, each with its own history and context */}
        <nav
          ref={landPillsRef}
          aria-label={t('chat.allLands')}
          className="flex gap-2 overflow-x-auto scrollbar-hide px-[var(--lf-gut)] py-2"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            aria-pressed={activeTab === 'general'}
            className={cn(
              'lf-pill shrink-0 border',
              activeTab === 'general'
                ? 'border-foreground bg-foreground text-background'
                : 'border-border bg-background text-foreground'
            )}
            style={{ minHeight: 44 }}
          >
            <MessageSquare className="h-[18px] w-[18px] shrink-0" aria-hidden />
            <span className="whitespace-nowrap">{t('chat.tabs.general', 'General')}</span>
          </button>

          {lands.length === 0 && !isLoadingHistory ? (
            <div className="lf-cap flex items-center gap-2 px-2 text-muted-foreground">
              <Mountain className="h-4 w-4 shrink-0" aria-hidden />
              <span className="whitespace-nowrap">{t('chat.noLands', 'No lands added yet')}</span>
            </div>
          ) : (
            lands.map(land => {
              const cropEmoji = land.current_crop?.icon || land.current_crop?.name?.charAt(0) || '🌾';
              const isActive = activeTab === land.id;
              return (
                <button
                  key={land.id}
                  type="button"
                  onClick={() => selectLandTab(land.id)}
                  aria-pressed={isActive}
                  className={cn(
                    'lf-pill shrink-0 border ps-2',
                    isActive
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-background text-foreground'
                  )}
                  style={{ minHeight: 44 }}
                >
                  <CropImage thumbOnly cropId={land.current_crop_id} cropName={typeof land.current_crop === 'string' ? land.current_crop : (land.name || '')} fallbackIcon={cropEmoji} className="h-7 w-7 shrink-0 rounded-full object-cover" />
                  <span className="max-w-[10rem] truncate">{land.name || t('home.unnamed_land')}</span>
                </button>
              );
            })
          )}
        </nav>
      </header>

      {/* Messages */}
      {/* pb-48 keeps the last message clear of the fixed composer and the home bar */}
      <main
        ref={scrollAreaRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-background pb-48"
      >
        <div className="mx-auto w-full max-w-2xl space-y-4 px-[var(--lf-gut)] py-4">
          {/* Loading history */}
          {isLoadingHistory && (
            <div className="flex flex-col items-center justify-center gap-3 py-12" role="status">
              <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
              <p className="lf-lab font-medium text-muted-foreground">
                {t('chat.loadingHistory', 'Loading your conversations...')}
              </p>
            </div>
          )}

          {/* Opening panel. On a land it is that land's context, and the header can bring it back at any time. */}
          {!isLoadingHistory && activeTab === 'general' && showWelcome && (
            <GeneralChatWelcomeCard onQuickAction={(query) => {
              setInputValue(query);
              setTimeout(() => sendMessage(query), 100);
            }} />
          )}
          {!isLoadingHistory && currentLand && (showWelcome || showLandContext) && (
            <LandContextCard
              land={currentLand}
              onQuickAction={(query) => {
                setShowLandContext(false);
                void sendMessage(query);
              }}
            />
          )}

          {/* Messages */}
          {currentMessages
            .filter(msg =>
              !searchQuery ||
              msg.content.toLowerCase().includes(searchQuery.toLowerCase())
            )
            .map((message) => (
              <ModernChatUI
                key={message.id}
                message={{
                  ...message,
                  isCopied: copiedMessageId === message.id,
                  isPlaying: playingMessageId === message.id
                }}
                onCopy={handleCopyMessage}
                onLike={handleFeedback}
                onShare={handleShare}
                onPlay={handlePlayMessage}
                onSuggestionSelect={handleSuggestionSelect}
                onClarificationSelect={handleClarificationSelect}
                onTakePhoto={() => setShowPhotoTool(true)}
                isLoadingSuggestion={isLoadingSuggestion}
              />
            ))}

          {/* Thinking: a ring turns round the companion mark, and the line names the land being thought about */}
          {isLoading && (
            <ChatWorkingCard
              steps={workingSteps.steps}
              fallback={loadingMessage || (currentLand
                ? t('living.ask.thinkingAbout', { land: currentLand.name || t('home.unnamed_land') })
                : t('chat.thinking', 'Analyzing your query...'))}
            />
          )}

          {/* Photo being read */}
          {pendingVisionAnalysis && isAnalyzingImage && (
            <VisionAnalysisCard
              imageUrl={pendingVisionAnalysis.imageUrl}
              isAnalyzing={true}
              error={pendingVisionAnalysis.error}
              language={language}
            />
          )}

          {/* Bottom spacing for fixed input area */}
          <div className="h-6" />
        </div>
      </main>

      {/* ═══════════════════════════════════════════════════════════════════════════
          FOOTER INPUT - Exact Match: chat_bottom.png Reference
          ═══════════════════════════════════════════════════════════════════════════ */}
      <footer className="fixed bottom-0 left-0 right-0 z-50">
        <div className="relative border-t border-border bg-background px-[var(--lf-gut)] pb-safe pt-2">
          {showJumpToLatest && (
            <button
              type="button"
              onClick={jumpToLatest}
              aria-label={t('chat.scrollToLatest')}
              className="absolute -top-14 left-1/2 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full border border-border bg-background text-foreground shadow-md active:bg-muted"
            >
              <ChevronDown className="h-5 w-5" aria-hidden />
            </button>
          )}
          {/* Attached Files Preview */}
          <AnimatePresence>
            {attachedFiles.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="flex gap-3 overflow-x-auto scrollbar-hide mb-2 pt-2 pr-2"
              >
                {attachedFiles.map((file, index) => (
                  <div key={`${file.name}-${file.lastModified}-${index}`} className="relative flex-shrink-0">
                    <div className="overflow-hidden rounded-2xl border border-border bg-muted" style={{ width: 'clamp(72px, 22vw, 96px)', height: 'clamp(72px, 22vw, 96px)' }}>
                      {file.type.startsWith('image/') ? (
                        <img src={attachmentPreviews[index]} alt={file.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1">
                          <Paperclip className="h-5 w-5 text-muted-foreground" aria-hidden />
                          <span className="lf-cap w-full truncate text-center text-muted-foreground">{file.name}</span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={t('living.chat.remove_attachment')}
                      onClick={() => setAttachedFiles(prev => prev.filter((_, i) => i !== index))}
                      className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full border-2 border-background bg-destructive text-destructive-foreground"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              setAttachedFiles(prev => [...prev, ...files]);
              e.target.value = '';
            }}
          />

          {/* ═══════════════════════════════════════════════════════════════════════════
              PILL INPUT - EXACT MATCH to reference image
              - Light border pill container
              - Paperclip + Camera on left (inside pill)
              - Input in center
              - Violet mic button on right (inside pill)
              ═══════════════════════════════════════════════════════════════════════════ */}
          {/* Daily quota indicator + over-limit blocker (no-op when unlimited) */}
          <ChatQuotaHeader />
          <ChatQuotaBanner />

          {/* Suggested next questions, then how advice should be given (organic, mixed, chemical) */}
          <div className="mb-2 flex items-center gap-2 overflow-x-auto scrollbar-hide" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            <FarmingModeBadge
              mode={farmingMode}
              onSelectModeKey={(modeKey) => sendMessage(modeKey)}
              className="shrink-0"
            />
            {!isLoading && quickReplies.slice(0, 4).map((reply, index) => (
              <button
                key={index}
                type="button"
                onClick={() => sendMessage(reply)}
                className="lf-pill shrink-0 whitespace-nowrap border border-border bg-background font-semibold text-foreground active:bg-muted"
              >
                {reply}
              </button>
            ))}
          </div>

          {/* Voice first: the mic is the largest control and sits under the thumb; photo is next; typing is the pill between them. */}
          <div className="mb-3 flex items-center gap-2">
            <button
              type="button"
              aria-label={t('living.ask.photo')}
              onClick={() => setShowPhotoTool(true)}
              className="grid shrink-0 place-items-center rounded-full bg-primary/10 text-primary"
              style={{ width: 'var(--lf-tap)', height: 'var(--lf-tap)' }}
            >
              <Camera className="h-6 w-6" aria-hidden />
            </button>

            <div className="flex min-w-0 flex-1 items-center rounded-full border-2 border-border bg-background ps-1 pe-3" style={{ minHeight: 'var(--lf-tap)' }}>
              <button
                type="button"
                aria-label={t('chat.input.attach_aria')}
                onClick={() => fileInputRef.current?.click()}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground"
              >
                <Paperclip className="h-5 w-5" aria-hidden />
              </button>
              <input
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('chat.input.placeholder', 'Type your message...')}
                className="min-w-0 flex-1 border-none bg-transparent py-2 text-base text-foreground outline-none placeholder:text-muted-foreground"
                disabled={isLoading}
              />
            </div>

            {inputValue.trim() || attachedFiles.length > 0 ? (
              <button
                type="button"
                aria-label={t('chat.input.send_aria')}
                onClick={() => sendMessage()}
                disabled={isLoading}
                className="grid shrink-0 place-items-center rounded-full bg-primary text-primary-foreground border border-border disabled:opacity-60"
                style={{ width: 'calc(var(--lf-tap) + 8px)', height: 'calc(var(--lf-tap) + 8px)' }}
              >
                {isLoading ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Send className="h-6 w-6" aria-hidden />}
              </button>
            ) : (
              <button
                type="button"
                aria-pressed={isListening}
                aria-label={t(isListening ? 'living.stop' : 'chat.input.voice_aria')}
                onClick={isListening ? stopListening : startListening}
                className={cn(
                  'grid shrink-0 place-items-center rounded-full border border-border',
                  isListening ? 'bg-destructive text-destructive-foreground ring-4 ring-destructive/25' : 'bg-primary text-primary-foreground',
                )}
                style={{ width: 'calc(var(--lf-tap) + 8px)', height: 'calc(var(--lf-tap) + 8px)' }}
              >
                {isListening ? <MicOff className="h-7 w-7" aria-hidden /> : <Mic className="h-7 w-7" aria-hidden />}
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
