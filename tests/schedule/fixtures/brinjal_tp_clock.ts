// Fixture transcribed from production rows read on 2026-12-01: the brinjal transplanted stage graph and
// its stage-wise irrigation guideline (crop_baseline_guidelines_v2). No decision rules: the test is about
// where each stage lands on the calendar, not about which practices are served.
// `stages(migrated)` returns the stage rows before (false) and after (true) migration
// 20261201130000_brinjal_transplant_stage_clock.sql, which changes clock_reference only.

const s = (id: string, code: string, growth: string, min: number, max: number, ref: string, clock: string, pi: number, concurrent = false) =>
  ({ id, crop_code: "brinjal", growth_stage: growth, stage_code: code, das_min: min, das_max: max, das_reference: ref, clock_reference: clock,
     cultivation_method: "transplanted", crop_cycle: "universal", phenology_index: pi, stage_node_type: "biological", is_active: true,
     is_concurrent_window: concurrent, boundary_grace_days: null, is_moisture_critical: null, gdd_min: null, gdd_max: null,
     base_temperature_c: null, kc_coefficient: null });

export function stages(migrated: boolean) {
  const field = migrated ? "transplanting" : "sowing";
  return [
    s("ee62227c-e225-4e9d-a597-c9bf497c0793", "BRINJAL_NURSERY", "nursery", 0, 30, "nursery_sowing", migrated ? "nursery_sowing" : "sowing", 1),
    s("596fb8cd-d016-4bb0-936e-5ad04be26bb8", "BRINJAL_TRANSPLANTING", "transplanting", 0, 6, "transplanting", field, 2),
    s("44f5b483-8d69-436d-97ca-b47a82fec6c7", "BRINJAL_VEGETATIVE", "vegetative", 7, 34, "transplanting", field, 3),
    s("5c40935d-7fe3-4946-96f5-7411016e72cd", "BRINJAL_FLOWERING", "flowering", 35, 49, "transplanting", field, 4),
    s("c8a9516c-bffb-4133-a91e-2860e0b7fd53", "BRINJAL_FRUITING", "fruiting", 50, 80, "transplanting", field, 5),
    s("629ecb80-eddb-4d91-83d1-8c34e9b73769", "BRINJAL_HARVEST", "harvest", 60, 180, "transplanting", field, 6, true),
  ];
}

const STAGE_ID: Record<string, string> = {
  nursery: "ee62227c-e225-4e9d-a597-c9bf497c0793", transplanting: "596fb8cd-d016-4bb0-936e-5ad04be26bb8",
  vegetative: "44f5b483-8d69-436d-97ca-b47a82fec6c7", flowering: "5c40935d-7fe3-4946-96f5-7411016e72cd",
  fruiting: "c8a9516c-bffb-4133-a91e-2860e0b7fd53", harvest: "629ecb80-eddb-4d91-83d1-8c34e9b73769",
};
const guide = (growth: string, a: number, b: number, every: number, mm: number) =>
  ({ id: `g-${growth}`, crop_code: "brinjal", growth_stage: growth, das_start: a, das_end: b, irrigation_interval_days: every,
     water_requirement_mm: mm, variety_id: null, stage_master_id: STAGE_ID[growth], is_active: true, source_reference: "fixture", notes: null, critical_moisture_percent: null });

export function fixture(migrated: boolean) {
  return {
    tables: {
      crop_stage_master: stages(migrated),
      variety_phenology_profile: [],
      crop_baseline_guidelines_v2: [guide("nursery", 0, 30, 2, 30), guide("transplanting", 0, 6, 3, 25), guide("vegetative", 7, 34, 4, 50),
        guide("flowering", 35, 49, 4, 60), guide("fruiting", 50, 80, 4, 65), guide("harvest", 60, 180, 5, 50)],
      decision_rules: [], observation_master: [], observation_translations: [], variety_cultivation_agronomy: [],
      crop_seed_rate_standard: [], fertilizer_recommendation_master: [], master_products: [], labor_rates: [],
      chemical_regulatory_status: [], task_type_map: [["irrigation", "irrigation"], ["monitoring", "monitoring"], ["harvest", "harvest"], ["nursery", "nursery"]].map(([category, task_type]) => ({ category, task_type })),
      cultivation_method_master: [{ method_code: "transplanted" }],
    },
    rpc: {},
  };
}

// Live schedule 70d1d57d (Brinjal Arka Anand, Kodoli Test Mala, 3.51 acre): transplanting with
// 28-day-old seedlings, so nursery sowing = transplanting - 28 days (what the new form sends).
export const INPUTS = {
  cropCode: "brinjal", cropId: "893a979f-ae5a-4620-9bc3-8b5f22a62542", cropLabel: "Brinjal", cropLabelLocal: null,
  varietyId: null, varietyName: "Brinjal Arka Anand", varietyNameLocal: null,
  cultivationMethod: "transplanted", stageClockMethod: "transplanted", cropCycle: "universal",
  landAreaAcres: 3.51, landAreaHa: 1.42044786, state: "Maharashtra", district: "Kolhapur", regionCode: "IN-MH",
  soilFertilityClass: null, soilTestId: null, farmingPolicy: "fertilizer_pesticide",
  sowingDate: "2026-11-03", transplantDate: "2026-12-01", gaps: [] as string[], provenance: {}, language: "en",
};
