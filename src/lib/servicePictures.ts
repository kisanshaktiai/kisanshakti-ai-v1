/**
 * Painted pictures of the service catalogue (public/service-pictures/*.webp).
 * They are ordinary small images made ahead of time, so nothing is drawn in
 * 3D on the phone. A family without a picture keeps its icon
 * (src/lib/providerIcons.ts).
 */
const BASE = '/service-pictures';
const url = (name: string) => `${BASE}/${name}.webp`;

const FAMILY_PICTURE: Record<string, string> = {
  LAND_PREP: 'scene-till',
  SOWING_PLANTING: 'scene-field',
  NURSERY: 'seedlings',
  IRRIGATION: 'pump',
  CROP_PROTECTION: 'drone',
  INTERCULTURE: 'scene-done',
  HARVESTING: 'harvester',
  RESIDUE: 'scene-harvested',
  TRANSPORT: 'tempo',
  LABOUR: 'people',
  MACHINERY_HIRE: 'tractor',
};

/** Pictures of single services that look different from their family. */
const SERVICE_PICTURE: Record<string, string> = {
  STUBBLE_SHAVER: 'scene-regrow',
  SOIL_TESTING: 'scene-bare',
  FERTILISER_APPLICATION: 'scene-field',
  CANE_HARVESTER: 'scene-harvested',
};

const TASK_PICTURE: Record<string, string> = {
  land_preparation: 'scene-till',
  irrigation: 'scene-water',
  pest_management: 'scene-spray',
  disease_management: 'scene-spray',
  growth_regulation: 'scene-spray',
  micronutrient: 'scene-spray',
  weed_management: 'scene-done',
  intercultural: 'scene-done',
  harvest: 'scene-harvested',
  post_harvest: 'scene-harvested',
  residue_management: 'scene-harvested',
};

/** The picture of a service or its family; null when neither has one. */
export function servicePicture(code: string | null | undefined, familyCode?: string | null): string | null {
  const name = (code && (SERVICE_PICTURE[code] ?? FAMILY_PICTURE[code])) || (familyCode && FAMILY_PICTURE[familyCode]) || null;
  return name ? url(name) : null;
}

/** The picture of a schedule task; the plain field when its kind has none. */
export function taskPicture(taskType: string | null | undefined): string {
  return url((taskType && TASK_PICTURE[taskType]) || 'scene-field');
}

export const LAND_PICTURE = {
  field: url('scene-field'),
  harvested: url('scene-harvested'),
  regrow: url('scene-regrow'),
  bare: url('scene-bare'),
  till: url('scene-till'),
  done: url('scene-done'),
} as const;

/**
 * Kinds of work a field needs by its size. Asked in the unit lands are measured
 * in when no provider is near to take the unit from; every other kind is asked
 * as one job.
 */
const BY_FIELD_SIZE = new Set(['LAND_PREP', 'SOWING_PLANTING', 'CROP_PROTECTION', 'INTERCULTURE', 'HARVESTING', 'RESIDUE', 'IRRIGATION']);
export function unitWhenNobodyIsNear(familyCode: string): string {
  return BY_FIELD_SIZE.has(familyCode) ? 'PER_ACRE' : 'PER_JOB';
}
