/**
 * farmerScopedFetch — one rule for every request the server answers only for the
 * Farmer workspace: once the person leaves it (switches role or signs out),
 * nothing new is sent, and reads still on their way are cancelled so their
 * refusal never reaches the app as a sign-in error.
 *
 * Saves already sent are left to finish: cancelling here would not stop the
 * server, only hide its answer. Everything else passes through untouched.
 * (lands-api applies the same rule inside landsApi.)
 */
import { useAccountStore } from '@/stores/accountStore';

const FARMER_FUNCTIONS = new Set([
  'schedules-api', 'env-intelligence', 'ai-smart-schedule', 'ai-crop-scan',
  'ai-agriculture-chat', 'ai-general-chat', 'proactive-question-seed',
  'voice-navigation-agent', 'community-moderate', 'community-caption-suggest',
]);
/** The sign-in service also serves every role; only these actions are farmer-only. */
const AUTH_FUNCTIONS = new Set(['tenant-config', 'farmer-auth']);
const FARMER_AUTH_ACTIONS = new Set([
  'getFarmerProfile', 'updateFarmerProfile', 'avatarUploadSign', 'chatMedia',
  'getSubscriptionOverview',
]);
/** POST actions that only read (or finish on the server anyway), so they may be cancelled. */
const CANCELLABLE_ACTIONS = new Set([
  'translate', 'yield_goal_options', 'method_suitability', 'planting_layout_options', 'narrate',
  'getFarmerProfile', 'getSubscriptionOverview',
]);

export function farmerWorkspaceOpen(): boolean {
  const { account, workspaceSwitching } = useAccountStore.getState();
  return !workspaceSwitching && (!account?.activeRole || account.activeRole === 'FARMER');
}

function actionOf(body: RequestInit['body']): string | null {
  if (typeof body !== 'string') return null;
  try {
    const action = JSON.parse(body)?.action;
    return typeof action === 'string' ? action : null;
  } catch {
    return null;
  }
}

/** Null = not farmer-only. */
function classify(input: RequestInfo | URL, init?: RequestInit): { cancellable: boolean } | null {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const name = /\/functions\/v1\/([^/?#]+)/.exec(url)?.[1];
  if (!name) return null;
  const action = actionOf(init?.body);
  const farmerOnly = FARMER_FUNCTIONS.has(name) ||
    (AUTH_FUNCTIONS.has(name) && !!action && FARMER_AUTH_ACTIONS.has(action));
  if (!farmerOnly) return null;
  const method = (init?.method ?? 'GET').toUpperCase();
  return { cancellable: method === 'GET' || (!!action && CANCELLABLE_ACTIONS.has(action)) };
}

export async function farmerScopedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = classify(input, init);
  if (!request) return fetch(input, init);
  if (!farmerWorkspaceOpen()) {
    throw new DOMException('This request belongs to the Farmer workspace.', 'AbortError');
  }
  if (!request.cancellable) return fetch(input, init);

  const controller = new AbortController();
  const cancel = () => controller.abort();
  const unsubscribe = useAccountStore.subscribe(() => { if (!farmerWorkspaceOpen()) cancel(); });
  window.addEventListener('ks:auth-logout', cancel);
  init?.signal?.addEventListener('abort', cancel);
  if (init?.signal?.aborted) cancel();
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    unsubscribe();
    window.removeEventListener('ks:auth-logout', cancel);
    init?.signal?.removeEventListener('abort', cancel);
  }
}
