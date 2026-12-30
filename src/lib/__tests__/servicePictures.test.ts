import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAND_PICTURE, equipmentPicture, nurseryKindPicture, servicePicture, taskPicture } from '../servicePictures';

const PUBLIC = path.resolve(__dirname, '../../../public');
const FOLDER = path.join(PUBLIC, 'service-pictures');
const isThere = (url: string | null) => !!url && existsSync(path.join(PUBLIC, url));

/** The codes the catalogue tables are seeded with, read from the migrations. */
const seeded = (table: string) => {
  const folder = path.resolve(__dirname, '../../../supabase/migrations');
  const codes = new Set<string>();
  for (const file of readdirSync(folder)) {
    const sql = readFileSync(path.join(folder, file), 'utf8');
    for (const block of sql.matchAll(new RegExp(`insert into (?:public\\.)?${table}\\b[\\s\\S]*?;`, 'gi'))) {
      for (const row of block[0].matchAll(/\(\s*'([A-Z][A-Z0-9_]+)'/g)) codes.add(row[1]);
    }
  }
  return [...codes];
};

describe('service pictures', () => {
  it('has a picture file for every kind and every service seeded in the catalogue', () => {
    const codes = seeded('service_categories');
    expect(codes.length).toBeGreaterThan(100);
    expect(codes.filter((code) => !isThere(servicePicture(code)))).toEqual([]);
  });

  it('has a picture file for every nursery kind and every machine', () => {
    for (const code of ['SEEDLING', 'SAPLING', 'GRAFT', 'TISSUE_CULTURE', 'SETT_CUTTING', 'ROOTSTOCK', 'NEW_KIND']) {
      expect(isThere(nurseryKindPicture(code))).toBe(true);
    }
    for (const code of [...seeded('equipment_types'), 'NEW_MACHINE']) expect(isThere(equipmentPicture(code))).toBe(true);
    for (const url of [...Object.values(LAND_PICTURE), taskPicture('irrigation'), taskPicture('harvest'), taskPicture(null)]) expect(isThere(url)).toBe(true);
  });

  it('gives a service added later the picture of its family, and nothing to an unknown family', () => {
    expect(servicePicture('NEW_SERVICE', 'REPAIR')).toBe(servicePicture('REPAIR'));
    expect(servicePicture('NEW_SERVICE', 'NEW_FAMILY')).toBeNull();
    expect(servicePicture(null)).toBeNull();
  });

  it('keeps every picture light for a small phone', () => {
    const heavy = readdirSync(FOLDER).filter((f) => !f.startsWith('scene-') && statSync(path.join(FOLDER, f)).size > 40 * 1024);
    expect(heavy).toEqual([]);
  });
});
