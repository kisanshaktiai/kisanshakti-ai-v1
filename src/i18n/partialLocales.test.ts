import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATED_LANGUAGES } from './config';

/**
 * Languages still being translated have some screen bundles and not others,
 * and are not offered in the pickers. Each bundle they do have must already
 * match English key for key and placeholder for placeholder, so that the day
 * the last bundle lands the language can be switched on without surprises.
 */
const ROOT = resolve(process.cwd(), 'src/i18n/locales');

function shape(node: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (typeof node === 'string') {
    out[prefix] = (node.match(/\{\{\w+\}\}/g) ?? []).sort().join(',');
  } else if (node && typeof node === 'object' && !Array.isArray(node)) {
    for (const [key, value] of Object.entries(node)) shape(value, prefix ? `${prefix}.${key}` : key, out);
  } else {
    out[prefix] = '';
  }
  return out;
}
const read = (lang: string, file: string) => JSON.parse(readFileSync(resolve(ROOT, lang, file), 'utf8'));
const strip = (d: Record<string, unknown>) => { const { __meta: _m, __qa: _q, ...rest } = d; return rest; };
const inProgress = readdirSync(ROOT)
  .filter((d) => statSync(resolve(ROOT, d)).isDirectory() && !TRANSLATED_LANGUAGES.includes(d));

describe('languages still being translated', () => {
  for (const lang of inProgress) {
    const files = readdirSync(resolve(ROOT, lang)).filter((f) => f.endsWith('.json')).sort();
    it(`${lang}: each bundle it has (${files.length}) matches English keys and placeholders, with no empty text`, () => {
      for (const file of files) {
        expect(existsSync(resolve(ROOT, 'en', file)), `${lang}/${file} has no English bundle`).toBe(true);
        const mine = shape(strip(read(lang, file)));
        expect(mine, `${lang}/${file}`).toEqual(shape(strip(read('en', file))));
        const empty = Object.entries(JSON.parse(JSON.stringify(strip(read(lang, file)))) as Record<string, unknown>).length === 0;
        expect(empty, `${lang}/${file} is empty`).toBe(false);
      }
    });
  }
});
