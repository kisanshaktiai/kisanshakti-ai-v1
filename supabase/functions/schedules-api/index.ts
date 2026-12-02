import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { corsHeaders } from '../_shared/cors.ts';
import { resolveVerifiedCaller, sessionRequiredResponse } from '../_shared/sessionVerify.ts';
import { readOwnedReviewDrafts } from './review-drafts.ts';

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Extract tenant and farmer IDs from headers
    const tenantId = req.headers.get('x-tenant-id');
    const farmerId = req.headers.get('x-farmer-id');

    // 2026-09-21 (F-SEC-1): identity comes from the verified session token,
    // never from these headers. Service-role callers (cron) are trusted as-is.
    const caller = await resolveVerifiedCaller(req);
    if (!caller) {
      console.warn('🚫 [SchedulesAPI] request without a verifiable session');
      return sessionRequiredResponse(corsHeaders);
    }
    if (caller.kind === 'farmer') {
      if (farmerId && farmerId !== caller.farmerId) {
        console.error('🚨 [SchedulesAPI] x-farmer-id does not match verified session', { header: farmerId, session: caller.farmerId });
        return new Response(
          JSON.stringify({ error: 'Forbidden', details: 'Farmer header does not match the session', code: 'FARMER_IDENTITY_MISMATCH' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      if (caller.tenantId && tenantId && tenantId !== caller.tenantId) {
        console.error('🚨 [SchedulesAPI] x-tenant-id does not match verified session', { header: tenantId, session: caller.tenantId });
        return new Response(
          JSON.stringify({ error: 'Forbidden', details: 'Tenant header does not match the session. Please log in again.', code: 'TENANT_IDENTITY_MISMATCH' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    }
    
    if (!tenantId || !farmerId) {
      console.error('❌ [SchedulesAPI] Missing required headers:', { tenantId, farmerId });
      return new Response(
        JSON.stringify({ 
          error: 'Missing required headers',
          details: 'x-tenant-id and x-farmer-id headers are required'
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ─────────────────────────────────────────────────────────────────
    // Tenant-Farmer Association Guard (F7 hardening)
    // Verify the claimed farmer actually belongs to the claimed tenant.
    // Prevents anon-key holders from spoofing arbitrary farmer IDs.
    // ─────────────────────────────────────────────────────────────────
    const { data: farmerRow, error: farmerErr } = await supabase
      .from('farmers')
      .select('id, tenant_id')
      .eq('id', farmerId)
      .maybeSingle();

    if (farmerErr) {
      // Transient DB/network error — do NOT return 403 (that blackholes the
      // session). Return 503 so the client retries.
      console.warn('🚫 [SchedulesAPI] Farmer lookup transient error:', { farmerId, error: farmerErr.message, code: (farmerErr as any).code });
      return new Response(
        JSON.stringify({ error: 'Service unavailable', details: 'Farmer lookup temporarily unavailable, please retry', code: 'FARMER_LOOKUP_TRANSIENT' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': '1' } }
      );
    }

    if (!farmerRow) {
      console.warn('🚫 [SchedulesAPI] Farmer not found:', { farmerId });
      return new Response(
        JSON.stringify({ error: 'Forbidden', details: 'Invalid farmer context' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (farmerRow.tenant_id !== tenantId) {
      console.warn('🚫 [SchedulesAPI] Tenant mismatch:', {
        claimed_tenant: tenantId,
        actual_tenant: farmerRow.tenant_id,
        farmer_id: farmerId,
      });
      return new Response(
        JSON.stringify({ error: 'Forbidden', details: 'Farmer does not belong to claimed tenant' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse URL to get path segments
    const url = new URL(req.url);
    const pathParts = url.pathname.split('/').filter(Boolean);
    const lastPart = pathParts.length > 1 ? pathParts[pathParts.length - 1] : null;

    // Review reads are independent of schedule generation and its release gates.
    if (lastPart === 'review-drafts') {
      const result = req.method === 'GET'
        ? await readOwnedReviewDrafts(supabase, { tenantId, farmerId }, url.searchParams.get('land_id'))
        : { status: 405, body: { error: 'Method not allowed' } };
      return new Response(JSON.stringify(result.body), {
        status: result.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Task sub-routes: /schedules-api/tasks/:taskId[/complete]
    const tasksIdx = pathParts.indexOf('tasks');
    const taskId = tasksIdx >= 0 ? (pathParts[tasksIdx + 1] || null) : null;
    const taskAction = tasksIdx >= 0 ? (pathParts[tasksIdx + 2] || null) : null;

    // Check if this is a /tasks route (collection)
    const isTasksRoute = lastPart === 'tasks';
    const scheduleId = (lastPart && lastPart !== 'schedules-api' && !isTasksRoute && !taskId) ? lastPart : null;
    const landIdParam = url.searchParams.get('land_id');
    const scheduleIdParam = url.searchParams.get('schedule_id');

    // Server-side ownership check for a task (never trust the client)
    const assertTaskOwnership = async (id: string) => {
      const { data: task, error } = await supabase
        .from('schedule_tasks')
        .select('id, schedule_id')
        .eq('id', id)
        .maybeSingle();
      if (error) return { ok: false as const, status: 503, message: 'Task lookup failed' };
      if (!task) return { ok: false as const, status: 404, message: 'Task not found' };
      const { data: sched, error: schedErr } = await supabase
        .from('crop_schedules')
        .select('id, farmer_id, tenant_id')
        .eq('id', task.schedule_id)
        .maybeSingle();
      if (schedErr) return { ok: false as const, status: 503, message: 'Schedule lookup failed' };
      if (!sched || sched.farmer_id !== farmerId || sched.tenant_id !== tenantId) {
        return { ok: false as const, status: 403, message: 'Task does not belong to this farmer' };
      }
      return { ok: true as const, task };
    };

    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });


    // PHASE 3A: Optional incremental + pagination params (backward-compatible)
    const sinceParam = url.searchParams.get('since'); // ISO8601 timestamp
    const limitParam = url.searchParams.get('limit');
    const cursorParam = url.searchParams.get('cursor'); // ISO8601 of last seen updated_at
    const parsedLimit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10) || 0, 1), 500) : null;

    console.log(`📅 [SchedulesAPI] ${req.method} request:`, { 
      isTasksRoute,
      scheduleId, 
      scheduleIdParam,
      landIdParam, 
      tenantId, 
      farmerId,
      sinceParam,
      parsedLimit,
      cursorParam,
    });

    // Try to set app session context
    try {
      await supabase.rpc('set_app_session', {
        p_tenant_id: tenantId,
        p_user_id: farmerId
      });
    } catch (rpcError) {
      console.warn('⚠️ [SchedulesAPI] set_app_session RPC not available:', rpcError);
    }

    switch (req.method) {
      case 'GET': {
        // Handle /tasks route
        if (isTasksRoute) {
          console.log('📋 [SchedulesAPI] Fetching tasks:', { scheduleIdParam, sinceParam, parsedLimit, cursorParam });
          
          const isDeltaMode = Boolean(sinceParam || cursorParam || parsedLimit);
          let query = supabase
            .from('schedule_tasks')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('farmer_id', farmerId)
            // Delta/pagination requires updated_at ordering; legacy callers keep task_date order.
            .order(isDeltaMode ? 'updated_at' : 'task_date', { ascending: true });
          // 2026-11-15: same-day tasks keep the generator's agronomic order (sequence_order) instead of
          // whatever order Postgres returns them in (seed treatment shown after scouting on day 0).
          if (!isDeltaMode) query = query.order('sequence_order', { ascending: true, nullsFirst: false });

          if (scheduleIdParam) {
            query = query.eq('schedule_id', scheduleIdParam);
          }
          if (sinceParam) {
            query = query.gt('updated_at', sinceParam);
          }
          if (cursorParam) {
            query = query.gt('updated_at', cursorParam);
          }
          if (parsedLimit) {
            query = query.limit(parsedLimit);
          }

          const { data, error } = await query;

          if (error) {
            console.error('❌ [SchedulesAPI] Error fetching tasks:', error);
            return new Response(
              JSON.stringify({ error: 'Failed to fetch tasks', details: error.message }),
              { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }

          const nextCursor = parsedLimit && data && data.length === parsedLimit
            ? (data[data.length - 1] as any)?.updated_at ?? null
            : null;

          console.log(`✅ [SchedulesAPI] Fetched ${data?.length || 0} tasks (delta=${isDeltaMode})`);
          return new Response(
            JSON.stringify({ data: data || [], next_cursor: nextCursor }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        
        if (scheduleId) {
          // Get single schedule
          console.log('📅 [SchedulesAPI] Fetching schedule by ID:', scheduleId);
          const { data, error } = await supabase
            .from('crop_schedules')
            .select('*')
            .eq('id', scheduleId)
            .eq('tenant_id', tenantId)
            .eq('farmer_id', farmerId)
            .single();

          if (error) {
            console.error('❌ [SchedulesAPI] Error fetching schedule:', error);
            return new Response(
              JSON.stringify({ error: 'Schedule not found', details: error.message }),
              { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }

          return new Response(
            JSON.stringify({ data }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } else {
          // List schedules
          console.log('📅 [SchedulesAPI] Fetching schedules list', { sinceParam, parsedLimit });
          let query = supabase
            .from('crop_schedules')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('farmer_id', farmerId)
            .eq('is_active', true)
            .order('created_at', { ascending: false });

          if (landIdParam) {
            query = query.eq('land_id', landIdParam);
          }
          // PHASE 3A: Optional incremental delta sync
          if (sinceParam) {
            query = query.gt('updated_at', sinceParam);
          }
          if (parsedLimit) {
            query = query.limit(parsedLimit);
          }

          const { data, error } = await query;

          if (error) {
            console.error('❌ [SchedulesAPI] Error fetching schedules:', error);
            return new Response(
              JSON.stringify({ error: 'Failed to fetch schedules', details: error.message }),
              { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }

          console.log(`✅ [SchedulesAPI] Fetched ${data?.length || 0} schedules (since=${sinceParam || 'none'})`);
          return new Response(
            JSON.stringify({ data: data || [] }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }

      case 'PATCH': {
        if (!taskId) return json({ error: 'Task ID is required' }, 400);
        const owns = await assertTaskOwnership(taskId);
        if (!owns.ok) return json({ error: owns.message }, owns.status);

        const body = await req.json().catch(() => ({}));
        const ALLOWED = [
          'task_name', 'task_description', 'task_date', 'priority',
          'instructions', 'is_pinned',
        ];
        if ('status' in body || 'completed_at' in body) {
          return json({ error: 'Use the authenticated /tasks/:taskId/complete operation for completion changes', code: 'COMPLETION_ENDPOINT_REQUIRED' }, 400);
        }
        const updates: Record<string, unknown> = {};
        for (const key of ALLOWED) {
          if (key in body) updates[key] = body[key];
        }
        if (Object.keys(updates).length === 0) {
          return json({ error: 'No updatable fields supplied' }, 400);
        }
        // A farmer's manual date edit remains pinned against nightly automation.
        if ('task_date' in updates) updates.is_pinned = true;
        updates.updated_at = new Date().toISOString();

        const { data, error } = await supabase
          .from('schedule_tasks')
          .update(updates)
          .eq('id', taskId)
          .select('*')
          .maybeSingle();

        if (error) {
          console.error('❌ [SchedulesAPI] Task update failed:', error);
          return json({ error: 'Failed to update task', details: error.message }, 500);
        }
        return json({ data });
      }

      case 'POST': {
        if (!taskId || taskAction !== 'complete') {
          return json({ error: 'Unsupported route' }, 404);
        }
        const owns = await assertTaskOwnership(taskId);
        if (!owns.ok) return json({ error: owns.message }, owns.status);

        const body = await req.json().catch(() => ({}));
        const completed = body?.completed !== false;
        // Idempotency key is supplied by the client and reused by fetch retries.
        // Older clients get a server-generated key; both routes use one DB transaction.
        const operationId = typeof body?.operation_id === 'string' &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.operation_id)
          ? body.operation_id : crypto.randomUUID();
        const { data: outcome, error } = await supabase.rpc('complete_schedule_task_atomic', {
          p_task_id: taskId,
          p_farmer_id: farmerId,
          p_operation_id: operationId,
          p_completed: completed,
          p_completed_at: body?.completed_at ?? null,
          p_actual_resources: body?.actual_resources ?? null,
          p_actual_cost: body?.actual_cost ?? null,
          p_notes: body?.notes ?? null,
          p_photos: Array.isArray(body?.photos) ? body.photos : null,
          p_weather_conditions: body?.weather_conditions ?? null,
          p_difficulty_rating: body?.difficulty_rating ?? null,
          p_effectiveness_rating: body?.effectiveness_rating ?? null,
        });
        if (error) {
          console.error('❌ [SchedulesAPI] Atomic completion failed:', error.message);
          // 2026-11-12 deployment contract: this function may be deployed before the migration that
          // installs the RPC. PostgREST reports a missing function as PGRST202 (42883 from Postgres).
          // That is a deployment fault, not a conflict the farmer can retry — say so, change nothing.
          if (error.code === 'PGRST202' || error.code === '42883') {
            return json({ error: 'Task completion service is not deployed yet. Nothing was changed.', code: 'COMPLETION_RPC_NOT_DEPLOYED' }, 503);
          }
          // 2026-12-02: the card's day has not come yet for this farmer (migration 20261202130000).
          // Nothing was recorded; the due day travels in `details` so the app can say it in his language.
          if (error.code === 'KS422') {
            return json({ error: 'This work is not due yet. Nothing was changed.', code: 'TASK_NOT_DUE_YET', due_date: error.details ?? null }, 422);
          }
          return json({ error: 'Failed to record task operation', code: 'TASK_OPERATION_FAILED' }, 409);
        }
        return json({ data: outcome?.task ?? null, idempotent: outcome?.idempotent === true, recurrence_open: outcome?.recurrence_open === true });
      }

      case 'DELETE': {

        if (!scheduleId || scheduleId === 'schedules-api') {
          return new Response(
            JSON.stringify({ error: 'Schedule ID is required for deletion' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        console.log('🗑️ [SchedulesAPI] Deleting schedule:', scheduleId);
        
        // Verify ownership, then SOFT-delete the schedule (is_active=false).
        // schedule_tasks are deliberately PRESERVED: the AFTER UPDATE trigger
        // trg_release_land_on_schedule_deactivate → fn_release_land_on_schedule_deactivate
        // computes had_started from lifecycle_status='GROWING' OR the existence of
        // completed schedule_tasks (verified live definition, 2026-08-28). Deleting the
        // tasks before this UPDATE destroyed that evidence, so had_started was wrong for
        // every task-progressed schedule. Task rows stay as the historical record; the
        // schedule row's is_active=false is what hides them from the app.
        const { data: owned, error: ownErr } = await supabase
          .from('crop_schedules')
          .select('id, land_id')
          .eq('id', scheduleId)
          .eq('tenant_id', tenantId)
          .eq('farmer_id', farmerId)
          .maybeSingle();

        if (ownErr) return json({ error: 'Schedule lookup failed' }, 503);
        if (!owned) return json({ error: 'Schedule not found for this farmer' }, 403);

        const { error } = await supabase
          .from('crop_schedules')
          .update({ 
            is_active: false,
            updated_at: new Date().toISOString()
          })
          .eq('id', scheduleId)
          .eq('tenant_id', tenantId)
          .eq('farmer_id', farmerId);


        if (error) {
          console.error('❌ [SchedulesAPI] Error deleting schedule:', error);
          return new Response(
            JSON.stringify({ error: 'Failed to delete schedule', details: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Mirror cleanup: deactivate land_crops rows tied to this schedule.
        // Never gate the primary deletion — log failures and continue.
        try {
          const nowIso = new Date().toISOString();

          const { error: lcErr, count: lcCount } = await supabase
            .from('land_crops')
            .update({ is_active: false, updated_at: nowIso }, { count: 'exact' })
            .eq('schedule_id', scheduleId)
            .eq('tenant_id', tenantId)
            .eq('farmer_id', farmerId)
            .eq('is_active', true);

          if (lcErr) {
            console.error('⚠️ [SchedulesAPI] land_crops deactivation failed (non-fatal):', lcErr.message);
          } else {
            console.log('✅ [SchedulesAPI] land_crops deactivated by schedule_id:', lcCount ?? 0);
          }

          // Legacy rows with schedule_id IS NULL: only safe when the land has
          // no other active schedule left.
          const landId = (owned as { land_id?: string | null }).land_id;
          if (landId) {
            const { data: stillActive, error: activeErr } = await supabase
              .from('crop_schedules')
              .select('id')
              .eq('land_id', landId)
              .eq('tenant_id', tenantId)
              .eq('farmer_id', farmerId)
              .eq('is_active', true)
              .limit(1);

            if (activeErr) {
              console.error('⚠️ [SchedulesAPI] Active-schedule check failed (non-fatal):', activeErr.message);
            } else if (!stillActive || stillActive.length === 0) {
              const { error: legacyErr, count: legacyCount } = await supabase
                .from('land_crops')
                .update({ is_active: false, updated_at: nowIso }, { count: 'exact' })
                .is('schedule_id', null)
                .eq('land_id', landId)
                .eq('tenant_id', tenantId)
                .eq('farmer_id', farmerId)
                .eq('is_active', true);

              if (legacyErr) {
                console.error('⚠️ [SchedulesAPI] Legacy land_crops deactivation failed (non-fatal):', legacyErr.message);
              } else {
                console.log('✅ [SchedulesAPI] Legacy land_crops deactivated:', legacyCount ?? 0);
              }
            } else {
              console.log('ℹ️ [SchedulesAPI] Land still has an active schedule; legacy rows untouched');
            }
          }
        } catch (mirrorErr) {
          console.error('⚠️ [SchedulesAPI] land_crops mirror cleanup threw (non-fatal):', mirrorErr);
        }

        console.log('✅ [SchedulesAPI] Schedule deleted (soft):', scheduleId);
        return new Response(
          JSON.stringify({ success: true }),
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
    console.error('❌ [SchedulesAPI] Unexpected error:', error);
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
