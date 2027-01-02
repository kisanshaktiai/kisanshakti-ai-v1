// Suggest a caption + hashtags + crop tags for a community post draft.
// Accepts: { text?: string, image_base64?: string, language: string }
//
// CHANGE LOG (newest first)
// 2027-01-02 — a verified farmer session is now required, with a per-farmer limit (it was open to anyone with the public
//   key); shared CORS headers, so the browser may send x-session-token. The answer keeps its shape, now asked for as a response schema instead of a function call
//   (GPT-5.6 refuses function calls in Chat Completions unless reasoning is off).
// 2026-09-27 — AI model SSOT: the model now comes from the AI model registry (task community.caption,
//   via callAITask) instead of the literal 'google/gemini-3-flash-preview' sent to the Lovable gateway.
//   Same messages, tools and forced tool_choice. Unavoidable differences: the call now has the router's
//   default 55 s timeout (previously none); a missing provider key or a timeout/network failure now answers
//   500 { error: "ai_unavailable", code: null } instead of 500 { error: "<exception text>" }; an unparseable
//   provider body now gives the empty caption fallback (router empty_output) instead of 500; after a 429
//   the router cools the provider for 5-8 s, so a call inside that window answers 500 (code null) without
//   reaching the provider; the error log carries the router's error class and the first 300 characters of
//   the provider body. Each call is recorded in ai_model_metrics.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { callAITask } from "../_shared/aiConfig.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { checkRateLimit } from "../_shared/rateLimiter.ts";
import { resolveVerifiedCaller, sessionRequiredResponse } from "../_shared/sessionVerify.ts";

// Service-role client for the AI model registry and usage ledger (created once per isolate).
const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const caller = await resolveVerifiedCaller(req);
    if (caller?.kind !== "farmer") return sessionRequiredResponse(corsHeaders);
    const rl = await checkRateLimit(caller.farmerId, "community:caption", { maxRequests: 10, windowMs: 600_000 });
    if (!rl.allowed) {
      return new Response(JSON.stringify({ error: "rate_limited" }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { text, image_base64, language = "en" } = await req.json();
    if (!text && !image_base64) {
      return new Response(JSON.stringify({ error: "text or image_base64 required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userParts: any[] = [];
    if (text) userParts.push({ type: "text", text: `Farmer's draft note:\n${text}` });
    if (image_base64) {
      userParts.push({
        type: "image_url",
        image_url: { url: `data:image/jpeg;base64,${image_base64}` },
      });
    }

    const r = await callAITask({
      db: supabase,
      task: "community.caption",
      functionName: "community-caption-suggest",
      farmerId: caller.farmerId,
      metadata: { caller: "caption-suggest" },
      messages: [
        {
          role: "system",
          content:
            `You help Indian farmers write short, friendly community posts in language code "${language}". Use natural rural vocabulary. Be concise (max 60 words). Detect any visible crop and possible issue.`,
        },
        { role: "user", content: userParts },
      ],
      reasoningEffort: "none",
      responseFormat: {
        type: "json_schema",
        json_schema: {
          name: "suggest_post", strict: true,
          schema: {
            type: "object",
            properties: {
              caption: { type: "string" },
              hashtags: { type: "array", items: { type: "string" } },
              crop: { type: ["string", "null"] },
              detected_issue: { type: ["string", "null"] },
            },
            required: ["caption", "hashtags", "crop", "detected_issue"],
            additionalProperties: false,
          },
        },
      },
    });

    // An answer without content (router: empty_output) keeps the old empty-caption fallback below.
    if (!r.ok && r.errorClass !== "empty_output") {
      const code = r.httpStatus ?? null;
      console.error("AI error", code, r.errorClass, r.detail);
      return new Response(JSON.stringify({ error: "ai_unavailable", code }), {
        status: code === 429 || code === 402 ? code : 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const args = r.ok ? r.content : undefined;
    const parsed = args ? JSON.parse(args) : { caption: "", hashtags: [] };

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("community-caption-suggest error", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
