// Note: docs/changelog.
// Which soil_health row may stand for a land. Rows that only fill the table (test data, regional defaults) are marked SEEDED_PLACEHOLDER by the
// database itself and are never a value of this land; a map estimate (SoilGrids) is used, but it is not a soil test.
export const isPlaceholderSoil = (row: any): boolean => JSON.stringify(row?.data_quality_flags ?? '').includes('SEEDED_PLACEHOLDER');
export const isSoilTest = (row: any): boolean => !!row && !isPlaceholderSoil(row) && String(row.source ?? '').trim().toLowerCase() !== 'soilgrid';
/** The newest real soil test, else the newest map estimate, else null. */
export function pickSoilRow(rows: any): any | null {
  const real = (Array.isArray(rows) ? rows : rows ? [rows] : []).filter((r: any) => !isPlaceholderSoil(r));
  const when = (r: any) => String(r.test_date ?? r.updated_at ?? r.created_at ?? '');
  const newest = (l: any[]) => [...l].sort((a, b) => when(b).localeCompare(when(a)))[0] ?? null;
  return newest(real.filter(isSoilTest)) ?? newest(real);
}
