// ai-smart-schedule/generator/scouting-signs.ts — which pests and diseases a stage's scouting card names (pure).
//
// 2026-12-29 — One line per problem, with the signs a farmer can see. A problem belongs on a stage's card when
// the database says so: the stages, crop age, region, method and crop cycle written on the problem
// (hypothesis_conditions), or, when it names no stage, the stages its own pest and disease rules name. Weather
// and soil conditions are not read here: on the day the schedule is made nobody knows them. No crop, pest or
// stage name is typed in this file, and no treatment is ever printed.
import type { CropProblem, ScoutingGraph } from "../db/scouting-graph.ts";
import { SCOUTING_ACTION_LINE } from "./watch-relevance.ts";

export interface ScoutingRule { rule_id: string; category?: string | null; priority?: number | null; region_code?: string | null }
export interface ScoutingStage {
  growthStage: string; stageCode: string | null;
  /** Stage window in days of crop age (nursery days included), and in days after transplanting when there is one. */
  ageFrom: number; ageTo: number; transplantOffset: number | null;
  /** Rules that name this stage. */
  ruleIds: ReadonlySet<string>;
}
export interface ScoutingContext { regionCode: string | null; methods: string[]; cropCycle: string | null }
export interface ScoutingSign { problem_id: string; name: string; signs: string[]; rule_ids: string[] }

/** Readability limit of one card. */
export const MAX_SCOUTING_LINES = 10;
const MAX_SIGNS_PER_PROBLEM = 2;
/** Of these lines at most this many go to one kind (pest or disease) while the other kind still has some. */
const MAX_OF_ONE_KIND = 5;
const PROTECTION = new Set(["pest", "disease", "proactive_pest", "ipm"]);
const low = (v: unknown) => String(v ?? "").trim().toLowerCase();

const asList = (value: unknown, key?: string): string[] => {
  const v = value && typeof value === "object" && !Array.isArray(value) && key ? (value as Record<string, unknown>)[key] ?? (value as Record<string, unknown>).values ?? (value as Record<string, unknown>).value : value;
  return (Array.isArray(v) ? v : typeof v === "string" ? [v] : []).map(low).filter(Boolean);
};
const bound = (value: unknown, key: "min" | "max"): number | null => {
  const v = value && typeof value === "object" ? (value as Record<string, unknown>)[key] : null;
  return v != null && Number.isFinite(Number(v)) ? Number(v) : null;
};
const namesStage = (tokens: string[], s: ScoutingStage) => {
  const growth = low(s.growthStage), code = low(s.stageCode);
  return tokens.some((t) => t === growth || t === code);
};
const overlaps = (value: unknown, from: number, to: number) => (bound(value, "max") ?? Infinity) >= from && (bound(value, "min") ?? -Infinity) <= to;

/** Does the problem belong to this stage of this farmer's crop? `named` = its database record names the stage. */
export function problemAtStage(p: CropProblem, s: ScoutingStage, ctx: ScoutingContext): boolean {
  let named = false;
  for (const c of p.conditions) {
    if (c.type === "STAGE") { const list = asList(c.value, "stages"); if (list.length) { if (!namesStage(list, s)) return false; named = true; } }
    else if (c.type === "DAS_RANGE") { if (!overlaps(c.value, s.ageFrom, s.ageTo)) return false; }
    else if (c.type === "DAT_RANGE") { if (s.transplantOffset == null || !overlaps(c.value, s.ageFrom - s.transplantOffset, s.ageTo - s.transplantOffset)) return false; }
    else if (c.type === "REGION") { const list = asList(c.value, "regions"); if (list.length && !list.includes(low(ctx.regionCode))) return false; }
    else if (c.type === "CULTIVATION_METHOD") { const list = asList(c.value, "methods"); if (list.length && !ctx.methods.some((m) => list.includes(low(m)))) return false; }
    else if (c.type === "BOOLEAN_GATE" && low(c.key) === "is_ratoon_crop") {
      const wanted = c.value && typeof c.value === "object" ? (c.value as Record<string, unknown>).value : c.value;
      if ((wanted === true) !== (low(ctx.cropCycle) === "ratoon")) return false;
    }
  }
  return named || p.ruleIds.some((id) => s.ruleIds.has(id));
}

/** The first sentence of a sign, without its closing mark: the catalogue also stores notes for the diagnosis screen. */
const shortSign = (label: string) => (label.split(/(?<=[.।])\s+|\s+—\s+/)[0] ?? label).trim().replace(/[.।]+$/, "");

function signsOf(p: CropProblem, graph: ScoutingGraph): string[] {
  const seen = p.conditions.filter((c) => c.type === "OBSERVATION").map((c) => ({ c, info: graph.signs.get(c.key) })).filter((x) => x.info);
  // A sign that tells this problem from others comes first; a general one (yellowing, wilting) only without such a sign.
  const diagnostic = seen.filter((x) => x.info!.diagnostic);
  return (diagnostic.length ? diagnostic : seen.filter((x) => x.c.discriminator))
    .sort((a, b) => Number(b.c.required) - Number(a.c.required) || Number(b.c.discriminator) - Number(a.c.discriminator) || b.c.weight - a.c.weight || a.c.key.localeCompare(b.c.key))
    .map((x) => shortSign(x.info!.label)).filter((l, i, all) => l && all.indexOf(l) === i).slice(0, MAX_SIGNS_PER_PROBLEM);
}

/**
 * The problems to look for at one stage, most important first: those the state's agricultural university names as
 * important for the crop, then problems the state has its own rules for, then those with more pest and disease rules, then by rule priority.
 */
export function scoutingSignsForStage(graph: ScoutingGraph, rules: ReadonlyMap<string, ScoutingRule>, s: ScoutingStage, ctx: ScoutingContext): ScoutingSign[] {
  const found = graph.problems.filter((p) => p.name && problemAtStage(p, s, ctx)).map((p) => {
    const own = p.ruleIds.map((id) => rules.get(id)).filter((r): r is ScoutingRule => !!r && PROTECTION.has(low(r.category)));
    return { p, own, listed: p.importantIn.includes(String(ctx.regionCode ?? "").trim().toUpperCase()), region: own.some((r) => low(r.region_code) !== "" && low(r.region_code) === low(ctx.regionCode)), top: Math.max(0, ...own.map((r) => Number(r.priority ?? 0))), signs: signsOf(p, graph) };
  }).filter((x) => x.own.length > 0 && x.signs.length > 0);
  found.sort((a, b) => Number(b.listed) - Number(a.listed) || Number(b.region) - Number(a.region) || b.own.length - a.own.length || b.top - a.top || a.p.id.localeCompare(b.p.id));
  const names = new Set<string>();
  // Where the state names its own important pests (or diseases) for this stage, the room left is not filled with those of
  // other states: a borer of eastern India stood on a card in Maharashtra.
  const stateNames = new Set(found.filter((x) => x.listed).map((x) => x.p.type));
  const once = found.filter((x) => { const k = low(x.p.name); return (x.listed || x.region || !stateNames.has(x.p.type)) && !names.has(k) && !!names.add(k); });
  // 2026-12-29: eight pests filled the card, so rust and smut were never looked for before the cane was ripe.
  const taken = new Map<string, number>();
  const first = once.filter((x) => { const n = (taken.get(x.p.type) ?? 0) + 1; taken.set(x.p.type, n); return n <= MAX_OF_ONE_KIND; });
  const chosen = new Set([...first, ...once.filter((x) => !first.includes(x))].slice(0, MAX_SCOUTING_LINES));
  return once.filter((x) => chosen.has(x))
    .map((x) => ({ problem_id: x.p.id, name: x.p.name, signs: x.signs, rule_ids: x.own.map((r) => r.rule_id) }));
}

/** Farmer lines of a scouting card; the last one says what to do on seeing a sign. */
export function scoutingLines(signs: ScoutingSign[]): string[] {
  if (!signs.length) return [];
  const lines = signs.map((s) => {
    const rest = s.signs.filter((x) => !low(x).includes(low(s.name)));
    return `Look for ${s.name}${rest.length ? `: ${rest.join("; ")}` : s.signs[0] && low(s.signs[0]) !== low(s.name) ? `: ${s.signs[0]}` : ""}.`;
  });
  return [...lines, SCOUTING_ACTION_LINE];
}
