/**
 * CHANGE LOG (newest first)
 * 2026-12-27 UTC — New. Poisoning check that runs before every other step of a turn.
 *
 * The words and the rules that combine them are one system_config row (`emergency_first_aid_gate`); the first-aid text
 * is `emergency_first_aid_text_<lang>`. Nothing is worded in code. The check compares whole words, so a word that only
 * contains another word (Marathi "about" contains "poison") is not a match. An entry that ends in * matches the start
 * of a word; an entry of several words must stand in the message in that order, side by side.
 *
 * Row shape: { "enabled": true, "groups": { "<name>": ["word", "stem*", "two words"] }, "rules": [["<name>", "<name>"], ["<name>"]] }
 * One rule is met when every group it names has a match.
 */
import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';

export interface EmergencyGate { enabled: boolean; groups: Record<string, string[]>; rules: string[][] }

export function parseEmergencyGate(raw: unknown): EmergencyGate | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const groups: Record<string, string[]> = {};
  for (const [name, list] of Object.entries((r.groups ?? {}) as Record<string, unknown>)) {
    if (Array.isArray(list)) groups[name] = list.map((x) => String(x ?? '').trim()).filter(Boolean);
  }
  const rules = (Array.isArray(r.rules) ? r.rules : [])
    .map((x) => (Array.isArray(x) ? x.map((y) => String(y ?? '')).filter(Boolean) : []))
    // a rule that names a group the row does not hold can never be met
    .filter((x) => x.length > 0 && x.every((g) => (groups[g] ?? []).length > 0));
  if (rules.length === 0) return null;
  return { enabled: r.enabled !== false, groups, rules };
}

function words(text: string): string[] {
  return String(text ?? '').normalize('NFC').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
}

function entryMatches(entry: string, message: string[]): boolean {
  const parts = entry.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean)
    .map((p) => ({ stem: p.endsWith('*'), w: words(p)[0] ?? '' })).filter((p) => p.w);
  if (parts.length === 0) return false;
  for (let i = 0; i + parts.length <= message.length; i++) {
    if (parts.every((p, k) => (p.stem ? message[i + k].startsWith(p.w) : message[i + k] === p.w))) return true;
  }
  return false;
}

/** Pure. Returns the rule that was met, or null. */
export function matchEmergency(text: string, gate: EmergencyGate | null): string[] | null {
  if (!gate || !gate.enabled) return null;
  const m = words(text);
  if (m.length === 0) return null;
  return gate.rules.find((rule) => rule.every((g) => gate.groups[g].some((e) => entryMatches(e, m)))) ?? null;
}

export function readEmergencyGate(): EmergencyGate | null {
  return parseEmergencyGate(getConfigRaw<unknown>('emergency_first_aid_gate', null));
}
