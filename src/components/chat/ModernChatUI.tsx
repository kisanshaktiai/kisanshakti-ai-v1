// EnhancedAIChatInterface = container (state/history/send).
// ModernChatUI = per-message renderer.
// All message-bubble/card changes go in ModernChatUI or the card components it imports.
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, User, Copy, ThumbsUp, ThumbsDown, Share2, Check, Zap, CheckCircle, Play, ListChecks } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ColorCodedCard } from './ColorCodedCard';
import { EnhancedSpeakerButton } from './EnhancedSpeakerButton';
import { RecommendationCards, type VisionAnalysisResult } from './RecommendationCards';
import { DiagnosisOnlyCard } from './DiagnosisOnlyCard';
import { SuggestionTypeSelector, type SuggestionType } from './SuggestionTypeSelector';
import { DecisionBrainCards, type DecisionBrainResponse } from './DecisionBrainCards';
import { AdvisorCard, type AdvisorCardData, type AdvisorCart } from './AdvisorCard';
import { useShopCart } from '@/living/shop/shopCart';
import { useNavigate } from 'react-router-dom';
import { DataAuditCards, type DataAudit } from './DataAuditCards';
import { ClarificationOptionsUI } from './ClarificationOptionsUI';
import { DiagnosticEscalationUI } from './DiagnosticEscalationUI';
import { CanonicalAdvisoryCard } from './CanonicalAdvisoryCard';
import { CitationReferences } from './CitationReferences';
import type { Message } from './types';
import { ChatWorkingList } from './ChatWorkingSteps';
import { useShownWorkingSteps } from '@/hooks/useChatWorkingSteps';

// ═══════════════════════════════════════════════════════════════════════════
// DIAGNOSTIC ESCALATION TYPES
// ═══════════════════════════════════════════════════════════════════════════

interface DiagnosticHypothesis {
  cause_code: string;
  cause_name: string;
  category: 'PEST' | 'DISEASE' | 'NUTRIENT' | 'WATER' | 'WEATHER' | 'OTHER';
  confidence: number;
  supporting_evidence: string[];
  confirming_evidence: string[];
  ruling_out_evidence: string[];
  explanation?: string;
}

interface RequiredInput {
  type: 'PHOTO' | 'SEVERITY' | 'DISTRIBUTION' | 'SYMPTOM_DETAIL';
  target: string;
  rationale: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  photo_guidance?: {
    what_to_capture: string;
    angle: string;
    lighting: string;
  };
}

export interface DiagnosticEscalationData {
  hypotheses: DiagnosticHypothesis[];
  required_inputs: RequiredInput[];
  current_confidence: number;
  threshold_for_treatment: number;
  diagnostic_summary?: string;
  interim_monitoring?: string[];
  photo_recommended?: boolean;
}


interface ModernChatUIProps {
  message: Message;
  onCopy: (messageId: string, content: string) => void;
  onLike: (messageId: string, isLike: boolean) => void;
  onShare: (content: string) => void;
  onPlay: (messageId: string, content: string) => void;
  onSuggestionSelect?: (messageId: string, type: SuggestionType) => void;
  onClarificationSelect?: (selectedOptions: string[]) => void;
  onTakePhoto?: () => void;
  isLoadingSuggestion?: boolean;
}

// Modern 2030-ready User bubble styling with glassmorphism - Using semantic tokens
const USER_BUBBLE_STYLES = {
  // Using semantic color tokens from design system
  gradients: [
    'from-primary via-primary/90 to-primary/80',
    'from-success via-success/90 to-success/80',
    'from-info via-info/90 to-info/80',
    'from-warning via-warning/90 to-warning/80',
  ],
  glow: [
    'shadow-[0_8px_32px_-8px_hsl(var(--primary)/0.5)]',
    'shadow-[0_8px_32px_-8px_hsl(var(--success)/0.5)]',
    'shadow-[0_8px_32px_-8px_hsl(var(--info)/0.5)]',
    'shadow-[0_8px_32px_-8px_hsl(var(--warning)/0.5)]',
  ],
  // Background overlays for glassmorphism
  overlay: [
    'bg-gradient-to-br from-white/20 via-white/10 to-transparent',
    'bg-gradient-to-br from-white/25 via-white/15 to-transparent',
  ]
};

// ✅ Helper to check if URL is a valid storage URL (not base64)
const isValidStorageUrl = (url: string | undefined): boolean => {
  if (!url) return false;
  return url.startsWith('https://') || url.startsWith('http://');
};

// ✅ Check if URL is base64 data
const isBase64Image = (url: string | undefined): boolean => {
  if (!url) return false;
  return url.startsWith('data:image/') || url.startsWith('data:video/');
};

// ✅ Get display-ready image URL (handles base64 and storage URLs)
const getImageSrc = (url: string | undefined): string | undefined => {
  if (!url) return undefined;
  // Both base64 and https URLs can be used directly as img src
  return url;
};

// ✅ Check if image URL is usable (either storage or base64)
const isUsableImageUrl = (url: string | undefined): boolean => {
  return isValidStorageUrl(url) || isBase64Image(url);
};

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CRITICAL FIX: Clean user message content for display
 * - Removes [obs_keys:...] patterns (backend parsing markers)
 * - Deduplicates repeated lines
 * - Shows only the farmer-friendly label
 * ═══════════════════════════════════════════════════════════════════════════
 */
const cleanUserMessageContent = (content: string): string => {
  if (!content) return '';
  
  // Step 1: Remove backend metadata patterns - these are for backend only
  let cleaned = content.replace(/\s*\[obs_keys:[^\]]+\]/g, '')
    .replace(/\s*\[cause:[^\]]+\]/g, '')
    .replace(/\s*\[rule_id:[^\]]+\]/g, '');
  
  // Step 2: Split into lines and deduplicate
  const lines = cleaned.split('\n').map(line => line.trim()).filter(Boolean);
  const uniqueLines: string[] = [];
  const seenLines = new Set<string>();
  
  for (const line of lines) {
    // Normalize for comparison (remove emojis and extra spaces)
    const normalized = line.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '').trim().toLowerCase();
    if (!seenLines.has(normalized) && normalized.length > 0) {
      seenLines.add(normalized);
      uniqueLines.push(line);
    }
  }
  
  // Step 3: Return cleaned content - show only the first unique line for selection messages
  // This prevents showing duplicate selected options
  if (uniqueLines.length === 1) {
    return uniqueLines[0];
  }
  
  return uniqueLines.join('\n');
};

export function ModernChatUI({ message, onCopy, onLike, onShare, onPlay, onSuggestionSelect, onClarificationSelect, onTakePhoto, isLoadingSuggestion }: ModernChatUIProps) {
  const { t, i18n } = useTranslation();
  const isUser = message.role === 'user';
  // What the answer was based on: closed until the farmer asks for it.
  const [showWorkingSteps, setShowWorkingSteps] = useState(false);
  const hasWorkingSteps = useShownWorkingSteps(message.workingSteps).shown.length > 0;
  const navigate = useNavigate();
  const currentLanguage = i18n.language || 'hi';
  
  // Get consistent gradient and glow based on message id hash
  const userStyleIndex = useMemo(() => {
    if (!isUser) return 0;
    const hash = message.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return hash % USER_BUBBLE_STYLES.gradients.length;
  }, [message.id, isUser]);
  
  const userGradient = USER_BUBBLE_STYLES.gradients[userStyleIndex];
  const userGlow = USER_BUBBLE_STYLES.glow[userStyleIndex];
  
  // ✅ FIXED: Get first valid image URL - check all possible sources
  const displayImageUrl = useMemo(() => {
    const url = getImageSrc(message.imageUrl) || 
           (message.imageUrls?.length ? getImageSrc(message.imageUrls[0]) : undefined);
    console.log(`[ModernChatUI] Message ${message.id} imageUrl:`, { 
      imageUrl: message.imageUrl, 
      imageUrls: message.imageUrls, 
      displayUrl: url?.substring(0, 100) 
    });
    return url;
  }, [message.imageUrl, message.imageUrls, message.id]);
  
  // ✅ FIXED: For user image/video messages, show ONLY the image (no text/cards)
  const isUserImageMessage = isUser && (message.messageType === 'image_analysis' || message.messageType === 'video_analysis');
  
  // ✅ Enhanced text formatter - handles numbered lists, bullets, line breaks, and FILTERS placeholder content
  const formatAIResponse = (text: string) => {
    if (!text) return null;
    
    // Step 0: ✅ FIX - Filter out template placeholder lines with "None", "N/A" or empty values
    // These indicate backend template failures that should not be shown to users
    const placeholderPatterns = [
      /^[•\-\*]\s*(None|N\/A)\s*$/i,                     // • None, • N/A
      /^[•\-\*]\s*\S+\s*-\s*N\/A\s*$/i,                  // • पाणी - N/A
      /^[•\-\*]\s*No treatment required\s*-\s*N\/A\s*$/i, // • No treatment required - N/A
      /^\d+\.\s*.*None.*घाला\s*$/i,                      // 1. ...None घाला
      /^\d+\.\s*अर्ध्?या?\s*पाण्यात\s*None\s*घाला\s*$/i, // अर्ध्या पाण्यात None घाला
      /^🛒\s*Materials:\s*$/i,                            // Empty Materials section header
      /^🧪\s*Mixing:\s*$/i,                               // Empty Mixing section header  
      /^[•\-\*]\s*$/,                                     // Empty bullet point
    ];
    
    // Step 1: Clean markdown symbols; digits of Indian scripts are shown as 0-9 like the rest of the app.
    let formatted = text
      .replace(/\*\*(.*?)\*\*/g, '$1')  // Remove **bold**
      .replace(/\*(.*?)\*/g, '$1')      // Remove *italic*
      .replace(/^#{1,6}\s+/gm, '')      // Remove ## headers
      .replace(/^-{3,}$/gm, '')         // Remove --- separators
      .replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F]/g,
        (d) => String((d.charCodeAt(0) - 0x66) & 0x0f));

    // Step 2: A list item written in the middle of a line ("... per hectare. - next item") starts its own line.
    // Nothing else is split: a ratio such as 120:60:40 or N:P2O5:K2O stays together on its line.
    formatted = formatted
      .replace(/([.:।])[ \t]+([•·\-])[ \t]+(?=\S)/g, '$1\n$2 ')
      .replace(/([^\n])(🟢|🟡|🔴|🟣|🔵|⚠️|✅|ℹ️|🌱|💧|🌾|📅|🎯|💰|📊|🏦|💵)/g, '$1\n\n$2');

    // Step 3: Clean up multiple newlines
    formatted = formatted
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+/, '')
      .trim();

    // Step 4: Split into lines and filter out placeholder lines
    const lines = formatted.split('\n').filter(line => {
      const trimmed = line.trim();
      if (!trimmed) return true; // Keep empty lines for spacing
      
      // Filter out placeholder patterns
      for (const pattern of placeholderPatterns) {
        if (pattern.test(trimmed)) {
          console.log('[ModernChatUI] Filtered placeholder line:', trimmed);
          return false;
        }
      }
      
      // Also filter lines that are just "- N/A" or have None as the main content
      if (/^\s*[•\-\*]?\s*(None|N\/A|null|undefined)\s*$/i.test(trimmed)) {
        return false;
      }
      
      return true;
    });
    
    // Step 5.5: ✅ CRITICAL FIX: If all lines were filtered, show fallback message
    if (lines.length === 0 || lines.every(line => !line.trim())) {
      console.log('[ModernChatUI] All lines filtered - showing fallback');
      const fallbackMessage = "मला समजले आहे. कृपया पुन्हा एकदा विचारा किंवा अधिक माहिती द्या. / Please ask again or provide more details.";
      return [
        <div key="fallback" className="mb-1.5 leading-relaxed text-sm md:text-base text-muted-foreground italic">
          {fallbackMessage}
        </div>
      ];
    }
    
    // Step 6: Render. Plain reading text in one colour and one size (Living Farm scale): paragraphs, list items
    // with a dot or their number in a fixed column, and emoji lines as small headings. No colouring by keyword:
    // words differ in every language, so a keyword rule colours the wrong lines.
    return lines.map((line, idx) => {
      const trimmedLine = line.trim();
      if (!trimmedLine) {
        return <div key={idx} className="h-2.5" />;
      }

      const numbered = trimmedLine.match(/^(\d{1,2})[.)]\s+(.+)$/);
      const bullet = trimmedLine.match(/^[•·\-\*]\s+(.+)$/);
      const isEmojiSection = /^[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u.test(trimmedLine);
      // reading size, the same as the answer card
      const base = 'lf-read break-words text-foreground';
      const style = { fontVariantNumeric: 'tabular-nums' } as const;

      if (numbered || bullet) {
        return (
          <div key={idx} className={cn(base, 'mb-1.5 flex gap-2.5 last:mb-0')} style={style}>
            {numbered ? (
              <span className="lf-cap mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/10 font-bold text-primary">{numbered[1]}</span>
            ) : (
              <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60" />
            )}
            <span className="min-w-0 flex-1">{numbered ? numbered[2] : bullet![1]}</span>
          </div>
        );
      }
      return (
        <div key={idx} className={cn(base, 'mb-1.5 last:mb-0', isEmojiSection && 'mt-3 font-semibold first:mt-0')} style={style}>
          {trimmedLine}
        </div>
      );
    });
  };

  // Check if this is an analysis response with full details
  const hasAnalysisResult = !isUser && message.analysisResult;
  const hasStructuredCards = !isUser && message.structuredResponse?.cards?.length > 0;
  // 2026-09-09 — the advisor card is the farmer contract (greeting → what → why → how → notes → products).
  // It comes from the backend as metadata.advisor_card and takes precedence over the legacy card set.
  const rawAdvisorCard: AdvisorCardData | null = (!isUser && (message as any)?.advisorCard) || null;
  // 2026-10-05 — a FACTS_ONLY card is the DB's English wording; in a regional language show the translated reply instead.
  const advisorCard: AdvisorCardData | null =
    rawAdvisorCard && (rawAdvisorCard as any).explained_by === 'FACTS_ONLY' && !String(currentLanguage).startsWith('en')
      ? null
      : rawAdvisorCard;
  // 2026-09-17 — the live response also carries structured_advisory on the same turn; without this gate its
  // plain-text branch is chosen first and the advisor card never renders.
  const hasCanonicalAdvisory = !isUser && !advisorCard && message.structuredAdvisory?.version;
  // read-aloud speaks what the farmer sees: the card when there is one
  const spokenText = advisorCard
    ? [advisorCard.greeting, advisorCard.what_happened, advisorCard.why, advisorCard.how_to_fix, ...(advisorCard.how_lines ?? [])].filter(Boolean).join('. ')
    : message.content;
  // The chat's product tiles add to the same cart as the Shop; "View cart" opens the Shop on its cart.
  const cartLines = useShopCart((s) => s.lines);
  const setCartQuantity = useShopCart((s) => s.setQuantity);
  const chatCart: AdvisorCart = {
    quantities: Object.fromEntries(cartLines.map((l) => [l.id, l.quantity])),
    setQuantity: (p, q) => { if (p.tenant_product_id) setCartQuantity({ id: p.tenant_product_id, name: p.name, company: p.company, price: p.price ?? null, unit: p.unit, image: p.image_url }, q); },
    open: () => navigate('/app/market?tab=browse&view=cart'),
  };
  const hasDecisionBrainResponse = !isUser && message.decisionBrainResponse;
  const hasDataAudit = !isUser && message.dataAudit;
  
  // ✅ Enhanced: Check if this is a clarification question with options
  // Also check for 'clarification' type from backend (mapped to CLARIFICATION_QUESTION)
  const hasClarificationOptions = !isUser && 
    (message.orchestratorType === 'CLARIFICATION_QUESTION' || 
     message.clarificationOptions?.options?.length > 0);
  
  // Extract clarification options from message metadata (primary) or parse from content (fallback)
  const clarificationData = useMemo(() => {
    // First priority: Use options from metadata
    if (message.clarificationOptions?.options?.length) {
      console.log(`[ClarificationUI] Using metadata options for message ${message.id}:`, message.clarificationOptions);
      return {
        question: message.clarificationOptions.question || message.content,
        options: message.clarificationOptions.options,
        selectionType: message.clarificationOptions.selectionType || 'SINGLE_CHOICE'
      };
    }
    
    // Only try to parse from content if orchestratorType indicates clarification
    if (!hasClarificationOptions) return null;
    
    // Fallback: Parse from content for implicit question patterns
    const content = message.content || '';
    
    // Enhanced pattern detection for multi-language questions
    const optionPatterns: Array<{ pattern: RegExp; options: Array<{ label: string; value: string }> }> = [
      // Flying vs crawling (Marathi)
      { 
        pattern: /उडतात\s*(का|किंवा)\s*चालतात/i,
        options: [
          { label: 'किडे उडतात', value: 'flying' },
          { label: 'किडे चालतात / रेंगतात', value: 'crawling' }
        ]
      },
      // Distribution patterns (Marathi)
      { 
        pattern: /एक\s*जाग(ी|ेवर)|एका\s*ठिकाणी\s*(का|किंवा)\s*पूर्ण|संपूर्ण/i,
        options: [
          { label: 'एका जागी / एका ठिकाणी', value: 'localized' },
          { label: 'संपूर्ण शेतात', value: 'widespread' }
        ]
      },
      // Edge vs center (Marathi)
      { 
        pattern: /कड(ा|े)\s*(का|किंवा)\s*मध्य/i,
        options: [
          { label: 'कडेला / बाहेरून', value: 'edge' },
          { label: 'मध्यभागी', value: 'center' }
        ]
      },
      // Hindi patterns
      { 
        pattern: /उड़ते\s*(हैं|है)\s*(या|अथवा)\s*चलते/i,
        options: [
          { label: 'कीड़े उड़ते हैं', value: 'flying' },
          { label: 'कीड़े चलते / रेंगते हैं', value: 'crawling' }
        ]
      }
    ];
    
    for (const { pattern, options } of optionPatterns) {
      if (pattern.test(content)) {
        console.log(`[ClarificationUI] Parsed options from content pattern for message ${message.id}`);
        return {
          question: content,
          options,
          selectionType: 'SINGLE_CHOICE' as const
        };
      }
    }
    
    return null;
  }, [hasClarificationOptions, message.clarificationOptions, message.content, message.id]);
  
  // ✅ NEW: Check for Diagnostic Escalation state
  const hasDiagnosticEscalation = message.orchestratorType === 'DIAGNOSTIC_ESCALATION' && message.diagnosticEscalationData;
  
  // ✅ Check if this is a targeted solution (user already selected suggestion type)
  const isTargetedSolution = message.messageType === 'targeted_solution' && message.suggestionType;
  
  // ✅ Check if awaiting suggestion selection (show diagnosis + selector)
  // Also check for crop mismatch - don't show selector if mismatch
  const isCropMismatch = hasAnalysisResult && message.analysisResult?.cropDetected?.matchesLandCrop === false;
  const awaitingSuggestion = hasAnalysisResult && 
    message.awaitingSuggestionSelection === true && 
    !isTargetedSolution &&
    !isCropMismatch;
  
  // ✅ FIXED: Only hide placeholder for USER messages, not assistant responses
  // Assistant responses should ALWAYS be shown even if they contain these strings
  const isPlaceholderContent = isUser && (
    message.content.includes('[📷') || 
    message.content.includes('[🎥') || 
    message.content === 'Analysis complete' ||
    message.content.includes('uploaded for analysis') ||
    message.content.includes('captured for analysis') ||
    message.content.includes('फोटो विश्लेषण') ||
    message.content.includes('वीडियो विश्लेषण') ||
    message.content.includes('फोटो विश्लेषणासाठी') ||
    message.content.includes('Photo for analysis') ||
    message.content.includes('Video for analysis')
  );
  
  // ✅ NEW: Check if assistant response is empty/error - show fallback
  const isEmptyAssistantResponse = !isUser && (!message.content || message.content.trim().length < 10) && 
    !hasAnalysisResult && !hasStructuredCards && !hasDecisionBrainResponse;
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.95 }}
      transition={{ 
        duration: 0.4, 
        type: "spring", 
        stiffness: 400, 
        damping: 30 
      }}
      className={cn(
        "flex mb-4 group",
        isUser ? 'justify-end' : 'flex-col items-stretch gap-2'
      )}
    >
      {/* Who is speaking: the farm companion mark, above its reply so the reply keeps the full width */}
      {!isUser && (
        <div className="lf-who text-muted-foreground">
          <span className="lf-spark" aria-hidden="true" />
          <span>{t('living.brief.who')}</span>
          {message.isPlaying && (
            <span className="inline-flex items-center gap-1.5 text-primary" role="status">
              <span className="lf-speak-bars" aria-hidden>
                {[0, 1, 2, 3].map((i) => <span key={i} style={{ ['--i' as string]: i }} />)}
              </span>
              {t('living.ask.speaking')}
            </span>
          )}
        </div>
      )}

      {/* Message Bubble */}
      <div className={cn(
        isUser ? "max-w-[80%] md:max-w-[70%]" : "max-w-full md:max-w-[95%]",
        isUser && "flex flex-col items-end"
      )}>
        <div
          className={cn(
            "relative",
            isUser
              ? "rounded-3xl rounded-ee-md bg-primary text-primary-foreground px-4 py-3"
              : "rounded-3xl rounded-ss-md border border-border bg-background p-0 overflow-hidden"
          )}
        >
          {/* ═══════════════════════════════════════════════════════════════════════════
              2030-READY CLARIFICATION OPTIONS UI
              Shows interactive buttons/checkboxes for Decision Brain clarification questions
              ═══════════════════════════════════════════════════════════════════════════ */}
          {/* ═══════════════════════════════════════════════════════════════════════════
              DIAGNOSTIC ESCALATION UI - Expert-level intermediate state
              Shows hypotheses, required inputs (photo CTA), and interim advice
              ═══════════════════════════════════════════════════════════════════════════ */}
          {hasDiagnosticEscalation && message.diagnosticEscalationData ? (
            <div className="p-4">
              <DiagnosticEscalationUI
                escalationData={message.diagnosticEscalationData}
                language={currentLanguage}
                onTakePhoto={onTakePhoto || (() => console.warn('[DiagnosticEscalation] onTakePhoto not provided'))}
                onSelectOption={(input, value) => {
                  console.log('[DiagnosticEscalation] Input selected:', input.type, value);
                  // TODO: Wire to orchestrator for follow-up handling
                }}
              />
              
              {/* Timestamp */}
              <div className="flex items-center justify-between text-xs mt-3 opacity-60 text-muted-foreground">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
                {message.traceId && (
                  <span className="font-mono text-xs text-muted-foreground/50">
                    {message.traceId.slice(-8)}
                  </span>
                )}
              </div>
            </div>
          ) : clarificationData && onClarificationSelect ? (
            <div className="p-4">
              <ClarificationOptionsUI
                question={clarificationData.question}
                options={clarificationData.options}
                selectionType={clarificationData.selectionType}
                language={currentLanguage}
                onSelect={onClarificationSelect}
                onTakePhoto={onTakePhoto}
              />
              
              {/* Timestamp */}
              <div className="flex items-center justify-between text-xs mt-3 opacity-60 text-muted-foreground">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
                {message.traceId && (
                  <span className="font-mono text-xs text-muted-foreground/50">
                    {message.traceId.slice(-8)}
                  </span>
                )}
              </div>
            </div>
          ) : awaitingSuggestion ? (
            <>
              {/* Diagnosis Only Card (no recommendations) */}
              <div className="p-3">
                <DiagnosisOnlyCard 
                  analysis={message.analysisResult!} 
                  imageUrl={displayImageUrl}
                  language={currentLanguage} 
                />
              </div>
              
              {/* Suggestion Type Selector */}
              <div className="p-3 pt-0">
                <SuggestionTypeSelector
                  onSelect={(type) => onSuggestionSelect?.(message.id, type)}
                  isLoading={isLoadingSuggestion}
                  language={currentLanguage}
                />
              </div>
              
              {/* Timestamp */}
              <div className="flex items-center justify-between text-xs mt-2 opacity-60 text-muted-foreground px-3 pb-2.5">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
              </div>
            </>
          ) : isTargetedSolution && hasAnalysisResult ? (
            <>
              {/* Full Recommendation Cards for targeted solution */}
              <div className="p-3">
                <RecommendationCards 
                  analysis={message.analysisResult!} 
                  language={currentLanguage}
                  suggestionType={message.suggestionType}
                />
              </div>
              
              {/* Timestamp */}
              <div className="flex items-center justify-between text-xs mt-2 opacity-60 text-muted-foreground px-3 pb-2.5">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
              </div>
            </>
          ) : hasAnalysisResult ? (
            <>
              {/* Fallback: Full Recommendation Cards (for old messages without awaitingSuggestionSelection flag) */}
              <div className="p-3">
                <DiagnosisOnlyCard 
                  analysis={message.analysisResult!} 
                  imageUrl={displayImageUrl}
                  language={currentLanguage} 
                />
              </div>
              
              {/* Timestamp */}
              <div className="flex items-center justify-between text-xs mt-2 opacity-60 text-muted-foreground px-3 pb-2.5">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
              </div>
            </>
          ) : hasCanonicalAdvisory ? (
            <>
              {/* Primary: Translated farmer-friendly narration */}
              {message.content && message.content.length > 20 && (
                <div className="px-3 py-2 text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                  {message.content}
                </div>
              )}
              {/* Timestamp */}
              <div className="flex items-center justify-between text-xs mt-1 opacity-60 text-muted-foreground px-3 pb-2.5">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
                {message.analytics?.responseTime && (
                  <span className="flex items-center gap-1 text-success">
                    ⚡ {message.analytics.responseTime}ms
                  </span>
                )}
              </div>
            </>
          ) : advisorCard ? (
            <>
              <AdvisorCard data={advisorCard} cart={chatCart} />
              <div className="flex items-center justify-between text-xs mt-2 opacity-60 text-muted-foreground px-3 pb-2.5">
                <span>{new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </>
          ) : hasDecisionBrainResponse ? (
            <>
              <DecisionBrainCards response={message.decisionBrainResponse!} />
              {/* Timestamp */}
              <div className="flex items-center justify-between text-xs mt-2 opacity-60 text-muted-foreground px-3 pb-2.5">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
                {message.analytics?.responseTime && (
                  <span className="flex items-center gap-1 text-success">
                    ⚡ {message.analytics.responseTime}ms
                  </span>
                )}
              </div>
            </>
          ) : hasStructuredCards ? (
            <>
              <div className="space-y-2 p-3">
                {message.structuredResponse!.cards.map((card, index) => (
                  <ColorCodedCard key={card.id} card={card} index={index} />
                ))}
              </div>
              {/* Timestamp & Token Usage */}
              <div className="flex items-center justify-between text-xs mt-2 opacity-60 text-muted-foreground px-3 pb-2.5">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
                {message.analytics?.tokensUsed?.total && (
                  <span className="flex items-center gap-1 text-primary/70">
                    <Zap className="h-3 w-3" />
                    {message.analytics.tokensUsed.total.toLocaleString()} tokens
                  </span>
                )}
              </div>
            </>
          ) : isUserImageMessage ? (
            // ✅ FIXED: User image/video messages - show ONLY the image (no text)
            <>
              {displayImageUrl && (
                <div className="p-1">
                  <div className="relative rounded-xl overflow-hidden border-2 border-white/20">
                    <img 
                      src={displayImageUrl} 
                      alt="Uploaded"
                      className="w-full max-h-48 object-cover"
                      loading="lazy"
                      onError={(e) => {
                        console.error('[ModernChatUI] Image load error:', displayImageUrl?.substring(0, 100));
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                    <div className="absolute bottom-2 right-2">
                      <Badge variant="secondary" className="bg-black/60 text-white text-xs">
                        {message.messageType === 'video_analysis' ? '🎥 Video' : '📷 Photo'}
                      </Badge>
                    </div>
                  </div>
                </div>
              )}
              {/* Timestamp */}
              <div className="flex items-center justify-end text-xs opacity-60 text-primary-foreground/80 px-2 pb-2">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
              </div>
            </>
          ) : (
            <>
              {/* Display attached images */}
              {displayImageUrl && (
                <div className={cn(
                  isUser ? "p-1 pb-2" : "px-3 pt-3"
                )}>
                  <div className={cn(
                    "relative rounded-xl overflow-hidden",
                    isUser ? "border-2 border-white/20" : "border border-border/30"
                  )}>
                    <img 
                      src={displayImageUrl} 
                      alt="Uploaded"
                      className={cn(
                        "w-full object-cover",
                        isUser ? "max-h-48" : "max-h-64"
                      )}
                      loading="lazy"
                      onError={(e) => {
                        console.error('[ModernChatUI] Image load error:', displayImageUrl?.substring(0, 100));
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                </div>
              )}
              
              {/* Multiple images support */}
              {message.imageUrls && message.imageUrls.length > 1 && (
                <div className={cn(
                  "grid grid-cols-2 gap-2",
                  isUser ? "p-1 pb-2" : "px-3 pt-3"
                )}>
                  {message.imageUrls.slice(1).map((url, idx) => (
                    <div key={idx} className={cn(
                      "relative rounded-lg overflow-hidden",
                      isUser ? "border-2 border-white/20" : "border border-border/30"
                    )}>
                      <img 
                        src={getImageSrc(url)} 
                        alt={`Upload ${idx + 2}`}
                        className="w-full h-32 object-cover"
                        loading="lazy"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
              
              {/* Message Text - hide placeholder content */}
              {!isPlaceholderContent && (
                <div 
                  className={cn(
                    "relative z-10",
                    // the user bubble already has its own padding
                    isUser ? "text-primary-foreground" : "px-4 py-3 text-foreground",
                    message.imageUrl && "pt-2"
                  )}
                  data-message-id={message.id}
                >
                  {isUser ? (
                    <span className="lf-read whitespace-pre-wrap break-words">
                      {/* CRITICAL FIX: Clean user messages - remove [obs_keys:...] patterns and deduplicate */}
                      {cleanUserMessageContent(message.content)}
                    </span>
                  ) : (
                    formatAIResponse(message.content)
                  )}
                </div>
              )}
              
              {/* References for a grounded General-chat answer: collapsed by default,
                  one tap to expand. Label text comes with the message (farmer's language). */}
              {!isUser && message.citations?.items?.length ? (
                <div className="px-4 pb-3">
                  <CitationReferences refs={message.citations} />
                </div>
              ) : null}

              {/* ✅ NEW: Data Audit Cards for debugging - shows what data was found/missing */}
              {hasDataAudit && message.dataAudit && (
                <div className="px-3 pb-2">
                  <DataAuditCards audit={message.dataAudit} />
                </div>
              )}
              
              {/* Timestamp, Token Usage & Trace ID */}
              <div className={cn(
                "flex items-center justify-between text-xs mt-1 opacity-60",
                isUser ? "text-primary-foreground/80" : "text-muted-foreground px-3 pb-2.5"
              )}>
                <span>
                  {new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
                <div className="flex items-center gap-2">
                  {/* PHASE 5: Trace ID display for debugging */}
                  {!isUser && message.traceId && (
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(message.traceId || '');
                        console.log('📋 Trace ID copied:', message.traceId);
                      }}
                      className="flex items-center gap-1 text-muted-foreground/60 hover:text-primary/70 transition-colors cursor-pointer"
                      title={`Copy trace ID: ${message.traceId}`}
                    >
                      <span className="font-mono text-xs">{message.traceId.substring(0, 16)}...</span>
                      <Copy className="h-2.5 w-2.5" />
                    </button>
                  )}
                  {!isUser && message.analytics?.tokensUsed?.total && (
                    <span className="flex items-center gap-1 text-primary/70">
                      <Zap className="h-3 w-3" />
                      {message.analytics.tokensUsed.total.toLocaleString()} tokens
                    </span>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Action Buttons - AI Messages Only */}
        {!isUser && (
          <motion.div
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="flex flex-wrap items-center gap-1 mt-2 px-1"
          >
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onCopy(message.id, message.content)}
              className="h-11 w-11 rounded-full hover:bg-muted/50"
            >
              {message.isCopied ? (
                <Check className="h-5 w-5 text-success" />
              ) : (
                <Copy className="h-5 w-5" />
              )}
            </Button>

            <EnhancedSpeakerButton
              className="h-11 w-11 rounded-full bg-primary/10 text-primary"
              messageId={message.id}
              content={message.content}
              language={currentLanguage}
              isPlaying={message.isPlaying}
              onPlayStateChange={() => onPlay(message.id, spokenText)}
            />

            <Button
              variant="ghost"
              size="icon"
              onClick={() => onShare(message.content)}
              className="h-11 w-11 rounded-full hover:bg-muted/50"
            >
              <Share2 className="h-5 w-5" />
            </Button>

            <div className="h-4 w-px bg-border/50 mx-1" />

            <Button
              variant="ghost"
              size="icon"
              onClick={() => onLike(message.id, true)}
              className={cn(
                "h-11 w-11 rounded-full hover:bg-muted/50",
                message.feedback === 'like' && "text-success"
              )}
            >
              <ThumbsUp className={cn(
                "h-5 w-5",
                message.feedback === 'like' && "fill-current"
              )} />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => onLike(message.id, false)}
              className={cn(
                "h-11 w-11 rounded-full hover:bg-muted/50",
                message.feedback === 'dislike' && "text-destructive"
              )}
            >
              <ThumbsDown className={cn(
                "h-5 w-5",
                message.feedback === 'dislike' && "fill-current"
              )} />
            </Button>

            {hasWorkingSteps && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowWorkingSteps((v) => !v)}
                aria-label={t('chat.working.show')}
                aria-expanded={showWorkingSteps}
                className={cn("h-11 w-11 rounded-full hover:bg-muted/50", showWorkingSteps && "bg-primary/10 text-primary")}
              >
                <ListChecks className="h-5 w-5" />
              </Button>
            )}
          </motion.div>
        )}

        {!isUser && hasWorkingSteps && showWorkingSteps && <ChatWorkingList steps={message.workingSteps!} />}
      </div>

    </motion.div>
  );
}
