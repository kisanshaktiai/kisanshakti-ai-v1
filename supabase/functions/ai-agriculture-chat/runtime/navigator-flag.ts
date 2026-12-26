/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG (audit trail — newest first, keep entries short)
 * 2026-12-26 19:38 UTC — Archive: docs/changelog/ai-agriculture-chat/runtime__navigator-flag.md
 */

import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';

const TRUTHY = new Set(['on', 'true', '1', 'yes', 'enabled']);
const FALSY  = new Set(['off', 'false', '0', 'no', 'disabled']);

function envFlag(name: string): boolean | null {
  try {
    const v = String(Deno.env.get(name) || '').trim().toLowerCase();
    if (!v) return null;
    if (TRUTHY.has(v)) return true;
    if (FALSY.has(v))  return false;
    return null;
  } catch {
    return null;
  }
}

function envList(name: string): Set<string> {
  try {
    const raw = String(Deno.env.get(name) || '').trim();
    if (!raw) return new Set();
    return new Set(raw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
  } catch {
    return new Set();
  }
}

export interface NavigatorFlagInput {
  readonly tenant_id?: string | null;
}

export interface NavigatorFlagState {
  /** When true, navigator output may drive the response. */
  readonly active: boolean;
  /** When true, navigator runs in shadow (log-only) mode every turn. */
  readonly shadow: boolean;
  readonly reason: string;
}

export function resolveNavigatorFlag(input: NavigatorFlagInput = {}): NavigatorFlagState {
  const cfg = getConfigJson<Record<string, unknown>>('decision_graph_navigator', {});
  const cfgList = (v: unknown): Set<string> | null =>
    Array.isArray(v) ? new Set(v.map((x) => String(x ?? '').trim().toLowerCase()).filter(Boolean)) : null;
  const shadow = typeof cfg.shadow === 'boolean' ? cfg.shadow : envFlag('NAVIGATOR_SHADOW') !== false; // default ON

  const tenant = String(input.tenant_id || '').trim().toLowerCase();

  // (1) Tenant blocklist — surgical rollback for a specific tenant
  const block = cfgList(cfg.tenants_off) ?? envList('DECISION_GRAPH_NAVIGATOR_TENANTS_OFF');
  if (tenant && block.has(tenant)) {
    return Object.freeze({ active: false, shadow, reason: 'tenant_blocklisted' });
  }

  // (2) Tenant allowlist (legacy staged rollout — no-op when empty)
  const allow = cfgList(cfg.tenants_on) ?? envList('DECISION_GRAPH_NAVIGATOR_TENANTS');
  if (tenant && allow.size > 0 && allow.has(tenant)) {
    return Object.freeze({ active: true, shadow, reason: 'tenant_allowlisted' });
  }

  // (3) Global switch: the system_config row first, then the environment variable
  if (typeof cfg.active === 'boolean') {
    return Object.freeze({ active: cfg.active, shadow, reason: cfg.active ? 'system_config_on' : 'system_config_off' });
  }
  const global = envFlag('DECISION_GRAPH_NAVIGATOR');
  if (global === true)  return Object.freeze({ active: true,  shadow, reason: 'global_env_on' });
  if (global === false) return Object.freeze({ active: false, shadow, reason: 'global_env_off' });

  // (4) Phase B default — navigator is the graph authority.
  return Object.freeze({ active: true, shadow, reason: 'default_on_phase_b' });
}
