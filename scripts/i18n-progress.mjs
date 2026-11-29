#!/usr/bin/env node
// Reports how much of the app's text each language has, bundle by bundle.
// A language is offered in the pickers only when it is complete and its code
// is added to TRANSLATED_LANGUAGES in src/i18n/config.ts.
//   node scripts/i18n-progress.mjs
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(process.cwd(), 'src/i18n/locales');
const count = (node) => (node && typeof node === 'object'
  ? Object.values(node).reduce((n, v) => n + count(v), 0)
  : typeof node === 'string' ? 1 : 0);
const files = readdirSync(resolve(ROOT, 'en')).filter((f) => f.endsWith('.json')).sort();
const sizes = Object.fromEntries(files.map((f) => [f, count(JSON.parse(readFileSync(resolve(ROOT, 'en', f), 'utf8')))]));
const total = Object.values(sizes).reduce((a, b) => a + b, 0);
const langs = readdirSync(ROOT).filter((d) => d !== 'en' && statSync(resolve(ROOT, d)).isDirectory()).sort();

console.log(`English: ${files.length} bundles, ${total} strings\n`);
for (const lang of langs) {
  const have = files.filter((f) => existsSync(resolve(ROOT, lang, f)));
  const done = have.reduce((n, f) => n + sizes[f], 0);
  const missing = files.filter((f) => !have.includes(f));
  console.log(`${lang}: ${have.length}/${files.length} bundles, ${done}/${total} strings (${((done / total) * 100).toFixed(1)}%)`
    + (missing.length && missing.length <= 6 ? `  missing: ${missing.join(', ')}` : ''));
}
