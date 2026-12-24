// ai-smart-schedule/db/university-scope.ts — whose recommendation a land follows (pure + one read).
//
// 2026-12-24 — A state can have several agricultural universities, each responsible for its own
// districts (public.agri_university, public.district_agri_university; the land's university is
// v_land_region.university_code). A practice row may name the university that published it in
// university_code; a row that names none is written for the whole of its region_code.
//
// Order of use for one land, the same for every crop and every practice table:
//   1. rows of the land's own university;
//   2. rows written for the whole state, and national rows, exactly as before;
//   3. rows of another university of the same state — only where the land's own university has
//      published nothing for that practice (so no land loses a recommendation it has today).
// Where one row is picked (fertilizer programme, stage window), the land's context decides first
// (water regime, season, variety, method); the university decides among rows that fit equally.
// The region gate itself (a row of another state is never used) stays where it already is.
// Nothing here is crop-specific and no university is named in code.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";

const norm = (v: unknown): string => String(v ?? "").trim().toLowerCase();

export interface UniversityScoped {
  university_code?: string | null;
}

/** own = the land's university; shared = names no university; other = another university. */
export function universityTier(row: UniversityScoped, universityCode: string | null | undefined): "own" | "shared" | "other" {
  const named = norm(row.university_code);
  if (!named) return "shared";
  const mine = norm(universityCode);
  return mine && named === mine ? "own" : "other";
}

export interface UniversityPreference<T> {
  rows: T[];
  /** Practices where rows of another university were set aside, with how many. */
  superseded: Array<{ practice: string; count: number }>;
}

/**
 * Multi-row practices (dated rules, watch rules): within one practice, when the land's own
 * university has rows, the rows of another university are set aside. Rows that name no
 * university always stay. With the land's university not known, nothing is set aside.
 */
export function preferOwnUniversity<T extends UniversityScoped>(
  rows: T[],
  universityCode: string | null | undefined,
  practiceOf: (row: T) => string,
): UniversityPreference<T> {
  if (!norm(universityCode)) return { rows, superseded: [] };
  const ownPractices = new Set<string>();
  for (const r of rows) if (universityTier(r, universityCode) === "own") ownPractices.add(norm(practiceOf(r)));
  if (!ownPractices.size) return { rows, superseded: [] };
  const dropped = new Map<string, number>();
  const kept = rows.filter((r) => {
    if (universityTier(r, universityCode) !== "other") return true;
    const practice = norm(practiceOf(r));
    if (!ownPractices.has(practice)) return true;
    dropped.set(practice, (dropped.get(practice) ?? 0) + 1);
    return false;
  });
  return { rows: kept, superseded: [...dropped.entries()].map(([practice, count]) => ({ practice, count })).sort((a, b) => a.practice.localeCompare(b.practice)) };
}

/**
 * decision_rules.university_code for one crop's rules, by rule_id. Read on its own and tolerantly:
 * before the column exists, or on any error, no rule names a university and every rule behaves as
 * it did. Only rules that name a university are returned.
 */
export async function getRuleUniversityCodes(supabase: SupabaseClient, cropCode: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    const { data, error } = await supabase
      .from("decision_rules")
      .select("rule_id, university_code")
      .eq("is_active", true)
      .not("university_code", "is", null)
      .or(`crop_code.ilike.${cropCode},crop_code.ilike.ALL`)
      .limit(5000);
    if (error) return out;
    for (const r of (data ?? []) as Array<Record<string, unknown>>) {
      const code = String(r.university_code ?? "").trim();
      if (code) out.set(String(r.rule_id), code);
    }
  } catch { /* column not present yet: no rule names a university */ }
  return out;
}

/** Copies the university onto rule rows fetched without that column. */
export function withRuleUniversity<T extends { rule_id?: unknown }>(rows: T[], codes: Map<string, string>): Array<T & UniversityScoped> {
  if (!codes.size) return rows as Array<T & UniversityScoped>;
  return rows.map((r) => ({ ...r, university_code: codes.get(String(r.rule_id)) ?? null }));
}
