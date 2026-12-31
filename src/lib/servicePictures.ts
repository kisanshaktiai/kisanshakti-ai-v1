/**
 * Painted pictures of the service catalogue (public/service-pictures/*.webp).
 * They are ordinary small images made ahead of time, so nothing is drawn in
 * 3D on the phone, and a phone fetches only the ones it shows (vite.config.ts
 * keeps them out of the first install). Every service has a picture of its
 * own, named after its catalogue code in small letters. A service added to the
 * catalogue later shows its family's picture until its own is made; a new
 * family keeps its icon (src/lib/providerIcons.ts).
 */
const BASE = '/service-pictures';
const url = (name: string) => `${BASE}/${name}.webp`;

const FAMILY_PICTURE: Record<string, string> = {
  LAND_PREP: 'scene-till',
  SOWING_PLANTING: 'seed_drill',
  NURSERY: 'seedlings',
  IRRIGATION: 'pump',
  CROP_PROTECTION: 'drone',
  INTERCULTURE: 'weeding_manual',
  HARVESTING: 'harvester',
  RESIDUE: 'residue_baling',
  POST_HARVEST: 'cleaning_grading',
  TRANSPORT: 'tempo',
  LABOUR: 'people',
  MACHINERY_HIRE: 'tractor',
  INFRASTRUCTURE: 'polyhouse_shadenet',
  SURVEY_ADVISORY: 'land_measurement',
  ANIMAL_ALLIED: 'veterinary',
  REPAIR: 'tractor_repair',
};

/** Services with a picture of their own: the file is the code in small letters. */
const SERVICES_WITH_PICTURE = new Set([
  'PLOUGHING', 'ROTAVATOR', 'CULTIVATOR_HARROW', 'SUBSOILING', 'LASER_LEVELLING', 'BUND_FORMING', 'STONE_STUBBLE_CLEARING', 'EARTHWORK',
  'FARM_POND', 'TRENCHING', 'FARM_ROAD', 'PUDDLING', 'TERRACING', 'TREE_FELLING', 'ANIMAL_DRAWN_TILLAGE', 'SILT_SPREADING',
  'SEED_DRILL', 'PRECISION_PLANTER', 'ZERO_TILL_SOWING', 'PADDY_TRANSPLANTER', 'CANE_PLANTER', 'TUBER_PLANTER', 'RAISED_BED',
  'MULCH_LAYING', 'MANUAL_TRANSPLANTING', 'SEED_TREATMENT_SERVICE', 'WET_DIRECT_SEEDING', 'RESIDUE_SEEDING', 'PIT_DIGGING',
  'SEEDLING_SUPPLY', 'GRAFTING_BUDDING', 'TISSUE_CULTURE_PLANTS', 'NURSERY_RAISING',
  'DRIP_INSTALL', 'SPRINKLER_INSTALL', 'MICRO_IRRIGATION_SERVICE', 'PIPELINE_LAYING', 'BOREWELL_DRILLING', 'WELL_WORK',
  'PUMP_INSTALL_REPAIR', 'SOLAR_PUMP', 'FERTIGATION_UNIT', 'WATER_TANKER', 'WATER_TESTING', 'BOREWELL_PUMP_LIFTING', 'BOREWELL_RECHARGE',
  'GROUNDWATER_SURVEY', 'FIELD_DEWATERING', 'CHANNEL_CLEANING',
  'SPRAY_MANUAL', 'SPRAY_POWER', 'SPRAY_TRACTOR', 'SPRAY_BLOWER', 'SPRAY_DRONE', 'FERTILISER_APPLICATION', 'FERTIGATION_SERVICE',
  'SOIL_TESTING', 'TISSUE_TESTING', 'SCOUTING_IPM', 'BIO_INPUT_SUPPLY', 'RODENT_STORAGE_PEST',
  'WEEDING_MANUAL', 'WEEDING_POWER', 'EARTHING_UP', 'PRUNING_TRAINING', 'THINNING_DESUCKERING', 'DETRASHING', 'FRUIT_BAGGING',
  'STAKING_TRELLIS', 'POLLINATION', 'LIVESTOCK_PENNING',
  'HARVEST_CREW', 'COMBINE_HARVESTER', 'REAPER', 'CANE_HARVESTER', 'CANE_CUTTING_CREW', 'COTTON_PICKING', 'FRUIT_HARVESTING',
  'ROOT_DIGGER', 'FODDER_HARVESTER', 'PALM_CLIMBING', 'TAPPING_CREW',
  'RESIDUE_BALING', 'RESIDUE_MULCHER', 'RESIDUE_INCORPORATION', 'STUBBLE_SHAVER', 'STRAW_REAPER',
  'THRESHING', 'SHELLING_DECORTICATING', 'CLEANING_GRADING', 'DRYING', 'GINNING_PRESSING', 'MILLING_PROCESSING', 'WAXING_PACKING',
  'RIPENING_CHAMBER', 'COLD_STORAGE', 'WAREHOUSING', 'DEHUSKING_PULPING', 'CURING_BOILING', 'OIL_EXTRACTION', 'JAGGERY_MAKING',
  'FIBRE_EXTRACTION', 'PARBOILING_POPPING',
  'TRACTOR_TRAILER', 'PICKUP_TRUCK', 'REEFER_TRANSPORT', 'BULK_TRANSPORT', 'CREW_TRANSPORT', 'LOADING_UNLOADING', 'ANIMAL_TRANSPORT',
  'BOAT_TRANSPORT',
  'GENERAL_LABOUR', 'SKILLED_OPERATOR', 'SPECIALIST_CREW', 'CROP_GUARDING',
  'TRACTOR_HIRE', 'POWER_TILLER_HIRE', 'IMPLEMENT_HIRE', 'EARTHMOVER_HIRE', 'GENERATOR_PUMP_HIRE',
  'POLYHOUSE_SHADENET', 'FENCING', 'VERMICOMPOST_UNIT', 'ANIMAL_SHED', 'STORAGE_STRUCTURE', 'SOLAR_POWER', 'WATER_STRUCTURES',
  'PROTECTIVE_NETTING', 'BIOGAS_UNIT',
  'LAND_MEASUREMENT', 'DRONE_SURVEY', 'REMOTE_SENSING_REPORT', 'AGRONOMY_ADVISORY', 'FARM_PLANNING', 'CERTIFICATION_SUPPORT',
  'DOCUMENT_SUPPORT', 'MARKET_LINKAGE',
  'VETERINARY', 'ARTIFICIAL_INSEMINATION', 'FODDER_CHOPPING_BALING', 'DAIRY_EQUIPMENT', 'POULTRY_SERVICE', 'BEEKEEPING_SERVICE',
  'FISHERY_SERVICE', 'SHEARING', 'SERICULTURE_SERVICE',
  'TRACTOR_REPAIR', 'WELDING_FABRICATION', 'ELECTRICAL_WORK', 'SPRAYER_REPAIR', 'TYRE_SERVICE', 'SOLAR_REPAIR', 'MOTOR_REWINDING',
  'BLACKSMITH_CARPENTRY',
]);

/** Kinds of nursery plant (nursery_item_kinds). */
const NURSERY_KIND_PICTURE: Record<string, string> = {
  SEEDLING: 'seedling_supply',
  SAPLING: 'kind_sapling',
  GRAFT: 'grafting_budding',
  TISSUE_CULTURE: 'tissue_culture_plants',
  SETT_CUTTING: 'kind_sett_cutting',
  ROOTSTOCK: 'kind_rootstock',
};

/** Kinds of provider (provider_types). */
const PROVIDER_TYPE_PICTURE: Record<string, string> = {
  INDIVIDUAL: 'skilled_operator',
  BUSINESS: 'warehousing',
  CUSTOM_HIRING_CENTRE: 'implement_hire',
  FPO_COOPERATIVE: 'general_labour',
  NURSERY: 'seedling_supply',
  STARTUP: 'spray_drone',
  INSTITUTION: 'soil_testing',
};

/** The people of the app, face only, on a clear ground. */
export const PERSON_PICTURE = {
  FARMER: '/service-pictures/face_farmer.webp',
  SERVICE_PROVIDER: '/service-pictures/face_provider.webp',
  CUSTOMER: '/service-pictures/face_customer.webp',
} as const;

/** Things and places that are no service of their own. */
export const THING_PICTURE = {
  clock: '/service-pictures/obj_clock.webp',
  calendar: '/service-pictures/obj_calendar.webp',
  pin: '/service-pictures/obj_pin.webp',
  market: '/service-pictures/customer_market.webp',
  basket: '/service-pictures/customer_basket.webp',
  pickup: '/service-pictures/pickup_truck.webp',
  advice: '/service-pictures/agronomy_advisory.webp',
  ledger: '/service-pictures/obj_ledger.webp',
  money: '/service-pictures/obj_money.webp',
} as const;

/** Kinds of machine (equipment_types). */
const EQUIPMENT_PICTURE: Record<string, string> = {
  TRACTOR: 'tractor',
  POWER_TILLER: 'power_tiller_hire',
  TILLAGE_IMPLEMENT: 'implement_hire',
  SEEDER_PLANTER: 'precision_planter',
  TRANSPLANTER: 'paddy_transplanter',
  SPRAYER: 'sprayer_repair',
  DRONE: 'drone',
  COMBINE_HARVESTER: 'combine_harvester',
  CANE_HARVESTER: 'cane_harvester',
  THRESHER: 'threshing',
  BALER: 'residue_baling',
  LASER_LEVELLER: 'laser_levelling',
  EARTHMOVER: 'earthmover_hire',
  BOREWELL_RIG: 'borewell_drilling',
  PUMP_SET: 'pump',
  TRANSPORT_VEHICLE: 'pickup_truck',
  TRAILER: 'tractor_trailer',
  OTHER: 'generator_pump_hire',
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
  if (code && SERVICES_WITH_PICTURE.has(code)) return url(code.toLowerCase());
  // "other work" of a family (OTHER_<family>) shows that family
  const name = (code && FAMILY_PICTURE[code.replace(/^OTHER_/, '')]) || (familyCode && FAMILY_PICTURE[familyCode]) || null;
  return name ? url(name) : null;
}

/** The picture of a kind of nursery plant; the seedling tray for a kind that has none. */
export function nurseryKindPicture(kind: string | null | undefined): string {
  return url((kind && NURSERY_KIND_PICTURE[kind]) || 'seedlings');
}

/** The picture of a kind of machine; the tractor for a kind that has none. */
export function equipmentPicture(type: string | null | undefined): string {
  return url((type && EQUIPMENT_PICTURE[type]) || 'tractor');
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

/** The picture of a kind of provider; one person with his machine for a kind that has none. */
export function providerTypePicture(type: string | null | undefined): string {
  return url((type && PROVIDER_TYPE_PICTURE[type]) || PROVIDER_TYPE_PICTURE.INDIVIDUAL);
}
