// 2026-12-11 — The frozen canonical context must carry the land data under the field names the
// orchestrator's land context really uses (fetchComprehensiveLandContext + the turn's weather reading).
// Values below are the live values of land 8897e53d on 2026-12-10 (soil_health source "soilgrid",
// ndvi_data 2026-12-09, land_weather_state reading), plus N/P/K to prove the *_kg_per_ha names.
import { assertEquals } from './assert.ts';
import { buildCanonicalContext } from '../../supabase/functions/ai-agriculture-chat/decision/canonical-context-contract.ts';

function land(extra: Record<string, unknown> = {}) {
  return {
    current_crop: 'wheat', crop_code: 'WHEAT', growth_stage: 'seedling', days_since_sowing: 10,
    district: 'Kolhapur', state: 'Maharashtra', village: 'kodoli',
    center_lat: 16.87444229, center_lon: 74.19,
    current_crop_variety_id: 'var-1',
    soil_health: {
      nitrogen_kg_per_ha: 210, phosphorus_kg_per_ha: 18, potassium_kg_per_ha: 300,
      ph: 6.7, ph_level: 6.7, organic_carbon: 1.86, soil_type: 'red', confidence_level: 'medium',
    },
    ndvi: { value: 0.527, ndvi_trend: 'DECLINING', captured_at: '2026-12-09' },
    crop_schedule: { crop_variety: 'Wheat HI-1544 (Pusa Ojaswi)', variety_id: 'var-1', sowing_date: '2026-11-30' },
    ...extra,
  };
}

Deno.test('CC1 soil N/P/K, organic carbon and confidence arrive from the land context names', () => {
  const c = buildCanonicalContext(land(), true)!;
  assertEquals(c.soil.nitrogen, 210);
  assertEquals(c.soil.phosphorus, 18);
  assertEquals(c.soil.potassium, 300);
  assertEquals((c.soil as any).organic_carbon_percent, 1.86);
  assertEquals((c.soil as any).confidence, 'medium');
  assertEquals(c.soil.ph, 6.7);
});

Deno.test('CC2 NDVI trend, longitude and variety id arrive', () => {
  const c = buildCanonicalContext(land(), true)!;
  assertEquals(c.ndvi.trend, 'DECLINING');
  assertEquals((c as any).geo.gps_lng, 74.19);
  assertEquals((c as any).geo.gps_lat, 16.87444229);
  assertEquals((c as any).variety_id, 'var-1');
});

Deno.test('CC3 the turn weather reading (current.temperature_c / humidity_percent) arrives; 24-hour rain is not copied into rainfall_mm', () => {
  const c = buildCanonicalContext(land({
    weather: { is_default: false, current: { temperature_c: 26.51, humidity_percent: 24, rainfall_last_24h_mm: 0 } },
  }), true)!;
  assertEquals(c.weather.temperature, 26.51);
  assertEquals(c.weather.humidity, 24);
  assertEquals(c.weather.rainfall_mm, null);
});

Deno.test('CC4 no weather reading attached: weather stays null, nothing is invented', () => {
  const c = buildCanonicalContext(land(), true)!;
  assertEquals(c.weather.temperature, null);
  assertEquals(c.weather.humidity, null);
});

Deno.test('CC5 land without soil row or NDVI: fields stay null', () => {
  const c = buildCanonicalContext(land({ soil_health: null, ndvi: null }), true)!;
  assertEquals(c.soil.nitrogen, null);
  assertEquals(c.ndvi.trend, null);
});
