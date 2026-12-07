import type { LandRow, LandEconomicsRow, FarmStateRow, WeatherStateRow, TaskRow, DecisionRow, SoilRow } from './reportEngine';
import type { TransactionRow } from './businessReport';
export interface CropOutcomeRow {
  id: string; land_id: string; crop_id: string | null; crop_name: string;
  sowing_date: string | null; actual_harvest_date: string | null;
  actual_yield_quintals: number | null; is_active: boolean;
}
export interface AnalyticsPayload {
  lands: LandRow[]; schedules: CropOutcomeRow[]; economics: LandEconomicsRow[];
  farmState: FarmStateRow[]; weather: WeatherStateRow[];
  ndvi: { land_id: string; acquisition_date: string; ndvi_value: number | null; is_fresh: boolean | null }[];
  tasks: TaskRow[]; decisions: DecisionRow[]; soil: SoilRow[];
  transactions: TransactionRow[]; unavailable: string[]; since: string; until: string;
}
