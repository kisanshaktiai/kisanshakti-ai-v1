# Decision brain — graph wiring and data pipeline audit (V4)

Measured on the live project on 29–30 December 2026 with read-only SQL, the
offline harness and the repository's own code. Anything not verified is marked.

## 1. The core finding

The land's weather, soil and greenness were **loaded but never used**.

| What the graph holds | Count | Usable by the code |
|---|---|---|
| WEATHER conditions on causes | 76 on 56 causes | **1** (`WH_COLD_FROST_DAMAGE`) |
| SOIL conditions on causes | 24 on 23 causes | **0** |
| NDVI conditions on causes | 0 | – |

`decision/land-environment.ts` reads a condition only in the structured shape
(`field`, `stat`, `window_days`, `role`, `source_id`). The other 99 rows carry
the old shape (`{"field":"temperature","value":80}`, or a bare number), so
`parseEnvironmentCondition` returns null and the row is skipped in silence.
Result: on a land with full weather, stage, soil and NDVI data, the diagnosis
was decided by the farmer's words alone.

## 2. The land data itself is present (9 active lands)

- Weather: 12–14 of the last 14 days of temperature, humidity, rain, wind,
  leaf wetness and soil-water depletion on every active land.
- NDVI: latest acquisition 21–24 December on all 9 lands.
- `land_farm_state`: daily, with water, canopy and gap flags.
- Gaps found: `land_gdd_daily` is missing for 2 active lands and stale for 1,
  so `tmax_c` / `tmin_c` read NO_DATA there; the weather cell's own observed
  daily maximum and minimum (`weather_aggregates`, `temp_source = observed`,
  23 days for most cells) was not read at all.

## 3. Soil

66 `soil_health` rows: 36 are `SEEDED_PLACEHOLDER` (test data and regional
defaults), 30 are SoilGrids map estimates holding pH and organic carbon only.
No measured N, P or K anywhere; `moisture_status` and
`soil_moisture_surface_percent` are empty in every row. Four readers in the
chat code took the newest row whatever it was, so placeholder N/P/K values
could reach a diagnosis.

## 4. Already-filled sources that the graph was not linked to

- `disease_risk_model`: **90 active models** with temperature, humidity,
  leaf-wetness, rain and stage thresholds, each citing an ICAR institute or
  SAU, for 11 crops — with **no link to `hypothesis_master`**.
- `risk_episodes`: 196 disease episodes computed from those models, unused by
  the graph.
- `epidemiology_threshold_evidence`: 23 rice rows (already carry a
  hypothesis_id).
- `variety_resistance`: 783 rows, 678 with no hypothesis_id — still a gap.

## 5. What this change does

**SQL** — `supabase/migrations/20261230090000_graph_environment_wiring.sql`

1. `disease_risk_model.hypothesis_id` added (foreign key + index) and filled
   for 86 of 90 active models from a hand-checked map. Four stay unlinked
   because no cause node exists: `CT_ALTERNARIA`, `CT_ROOT_ROT_RISK`,
   `MAIZE_SMUT`, and any model whose cause is inactive.
2. Structured WEATHER rows generated from those models: mean temperature
   between the model's limits, mean humidity, maximum leaf wetness, total
   rain, all over the last 7 days of the land's own record. Role is **rank**
   only — such a row moves confidence by 0.05 up to a cap of 0.15
   (`hypothesis_environment_rank_weight` / `_cap`); it never eliminates a cause.
3. 13 rows typed from printed Indian sources for causes the model table does
   not cover, each carrying the page it was read from:
   TNAU Agritech crop-protection pages (black gram anthracnose 15–20 °C and
   RH above 90; black gram root rot day temperature 30 °C and above; cotton
   Verticillium 15–20 °C), PAU Package of Practices Kharif 2026 p100
   (groundnut tikka 25–30 °C), MPKV Krishi Darshani 2026 p169 (tomato fruit
   set suffers above 32 °C), and water-stress rows reading this land's own
   water balance (`depletion_ratio` ≥ 1) for sugarcane drought (p99), soybean
   drought (p74), soybean charcoal rot (p76), soybean sucking pests (p74),
   rabi jowar charcoal rot (p42) and groundnut moisture stress (p71).
4. `weather_field_master` rows for the eight structured field names.
5. Settings: `environment_soil_measured_sources` (which soil sources count as
   measured — an estimate can only rank, never rule out),
   `environment_window_policy` (80 % of the window's days must be recorded and
   the newest day at most 2 days old), and `land_evidence_texts`.

No row is deleted and no cause is retired. The 99 old-shape rows stay exactly
as they are; the file is safe to run twice and ends with a read-only check.

**Code** (branch `claude/festive-lamport-lh2fdt`)

- `utils/soil-rows.ts` (new): a placeholder row is never the land's value; the
  newest real test wins over a newer map estimate. Used by all four readers
  (`agents/orchestrator.ts` ×2, `decision/authoritative-state-loader.ts`,
  `decision/land-environment.ts`) and `soil_tested` is now true only for a
  real test.
- `decision/land-environment.ts`: when `land_gdd_daily` is thin, the land's
  weather cell's observed daily maximum and minimum fill `tmax_c` / `tmin_c`.
- `decision/land-evidence.ts` (new): under a confirmed cause the farmer now
  sees what this land actually shows — crop age and stage, the last 7 days'
  mean temperature, range, humidity and rain, whether that weather suits the
  cause, whether the soil is under water stress, and the satellite greenness
  with its date. Every sentence comes from `land_evidence_texts`; no LLM text,
  and nothing is shown if the record is older than the freshness bar.

## 6. Tests

- New unit tests: `land-evidence_test.ts` (7), `soil-rows_test.ts` (3) — all pass.
- Suite: 206 pass, 28 fail; the same 28 failures as before this change.
- `deno check` on the function: clean. Deploy size 4,438,548 bytes.
- Offline replay of 294 recorded cases against the pre-change baseline: every
  farmer reply identical.
- Offline proof of the new path (patched copy of the live data): the block is
  built in Marathi with the land's real stage, 7-day weather, water state and
  NDVI, and the weather check runs for the linked causes.

## 7. Still open (not done in this change)

- 4 risk models and `variety_resistance` (678 rows) have no cause link.
- Soil has no measured N, P, K for any land, and no measured moisture; the
  water balance is the only moisture signal.
- NDVI is still no condition of any cause — it is reported to the farmer but
  does not move confidence.
- Causes with printed conditions that need a field the record does not hold
  (soil temperature for cotton and maize root/charcoal rots; standing water
  for pigeon pea Phytophthora) are left as gaps rather than approximated.
- The freshness bar means a weather cron that falls 3 days behind turns every
  weather check into NO_DATA. Worth an alert.
