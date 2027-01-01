// Approved teaching photos on sign cards, and the copy of approved photos into the bucket.
import { assertEquals, assert } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { attachReferencePhotos } from '../../../../supabase/functions/ai-agriculture-chat/runtime/reference-photos.ts';
import { downloadUrl, handle } from '../../../../supabase/functions/reference-photo-import/index.ts';

type Row = Record<string, any>;

/** A small in-memory stand-in for the database client: filters really filter. */
function fakeDb(tables: Record<string, Row[]>, opts: { fail?: string } = {}) {
  const uploads: string[] = [];
  return {
    uploads,
    from(table: string) {
      let rows = tables[table] ?? [];
      let patch: Row | null = null;
      const q: any = {
        select: () => q, order: () => q,
        limit: (n: number) => { rows = rows.slice(0, n); return q; },
        eq: (c: string, v: unknown) => { rows = rows.filter((r) => r[c] === v); return q; },
        in: (c: string, v: unknown[]) => { rows = rows.filter((r) => v.includes(r[c])); return q; },
        is: (c: string, v: unknown) => { rows = rows.filter((r) => (r[c] ?? null) === v); return q; },
        not: (c: string, _o: string, v: unknown) => { rows = rows.filter((r) => (r[c] ?? null) !== v); return q; },
        update: (p: Row) => { patch = p; return q; },
        then: (ok: any) => {
          if (opts.fail === table) return ok({ data: null, error: { message: `${table} is not there` } });
          if (patch) rows.forEach((r) => Object.assign(r, patch));
          return ok({ data: rows, error: null });
        },
      };
      return q;
    },
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (p: string) => ({ data: { publicUrl: `https://files/${bucket}/${p}` } }),
        upload: (p: string) => { uploads.push(p); return Promise.resolve({ error: null }); },
      }),
    },
  };
}

const photo = (o: Row): Row => ({
  id: o.photo_code, crop_code: 'wheat', observation_code: 'yellow_stripes_on_leaves', growth_stages: [], storage_bucket: 'reference-photos',
  storage_path: `wheat/${o.photo_code}.jpg`, attribution_text: 'A, CC BY 4.0', licence_code: 'CC BY 4.0', priority: 100, is_farmer_servable: true, ...o,
});
const cards = (): any[] => [
  { label: 'Yellow stripes', observation_key: 'yellow_stripes_on_leaves', observation_code: 'yellow_stripes_on_leaves', hypothesis_id: 'WH_YELLOW_RUST' },
  { label: 'None of these', observation_key: 'none_of_these' },
];
const ctx = (supabase: any, o: Row = {}) => ({ supabase, cropCode: 'WHEAT', growthStage: 'booting', language: 'mr', ...o });

Deno.test('the approved photo of the same sign is put on the card, with its caption and credit', async () => {
  const db = fakeDb({
    symptom_reference_photo: [photo({ photo_code: 'b' }), photo({ photo_code: 'a', priority: 10 })],
    symptom_reference_photo_translations: [{ photo_id: 'a', language_code: 'mr', caption: 'पट्टे पहा' }, { photo_id: 'a', language_code: 'en', caption: 'See the stripes' }],
  });
  const o = cards();
  assertEquals(await attachReferencePhotos(o, ctx(db)), 1);
  assertEquals(o[0].reference_photo.url, 'https://files/reference-photos/wheat/a.jpg');
  assertEquals(o[0].reference_photo.caption, 'पट्टे पहा');
  assertEquals(o[0].reference_photo.credit, 'A, CC BY 4.0');
  assertEquals(o[1].reference_photo, undefined);
});

Deno.test('no photo: not ready, another crop, another sign of the same cause, or another stage', async () => {
  for (const bad of [
    { is_farmer_servable: false }, { crop_code: 'sugarcane' },
    { observation_code: null, hypothesis_id: 'WH_YELLOW_RUST' }, { growth_stages: ['harvest'] },
  ]) {
    const o = cards();
    assertEquals(await attachReferencePhotos(o, ctx(fakeDb({ symptom_reference_photo: [photo({ photo_code: 'a', ...bad })] }))), 0, JSON.stringify(bad));
    assertEquals(o, cards());
  }
});

Deno.test('a missing table or missing cards never breaks the answer', async () => {
  const o = cards();
  assertEquals(await attachReferencePhotos(o, ctx(fakeDb({}, { fail: 'symptom_reference_photo' }))), 0);
  assertEquals(o, cards());
  assertEquals(await attachReferencePhotos(undefined, ctx(fakeDb({}))), 0);
  assertEquals(await attachReferencePhotos(['plain text'], ctx(fakeDb({}))), 0);
});

const web = (o: Row): Row => photo({
  storage_path: null, is_active: true, expert_approved: true, review_status: 'APPROVED', permission_status: 'OPEN_LICENCE',
  source_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/X.jpg', image_width_px: 3000, ...o,
});
const post = (body: unknown) => new Request('https://x', { method: 'POST', body: JSON.stringify(body) });
const jpg = () => Promise.resolve(new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }));

Deno.test('import copies only approved photos with permission, and a second call copies nothing', async () => {
  const rows = [web({ photo_code: 'ok' }), web({ photo_code: 'pending', expert_approved: false, review_status: 'PENDING' }), web({ photo_code: 'noright', permission_status: 'NEEDED' })];
  const db = fakeDb({ symptom_reference_photo: rows });
  assertEquals((await (await handle(post({ dry_run: true }), db, jpg as any, 0)).json()).would_copy, ['ok']);
  assertEquals(db.uploads, []);
  assertEquals((await (await handle(post({}), db, jpg as any, 0)).json()).copied, ['ok']);
  assertEquals(rows.map((r) => r.storage_path), ['wheat/ok.jpg', null, null]);
  assertEquals((await (await handle(post({}), db, jpg as any, 0)).json()).copied, []);
});

Deno.test('import refuses a web page in place of a photo, and stops when the site says slow down', async () => {
  const rows = [web({ photo_code: 'a' }), web({ photo_code: 'b' })];
  const db = fakeDb({ symptom_reference_photo: rows });
  const html = () => Promise.resolve(new Response('<html>', { headers: { 'content-type': 'text/html' } }));
  const r1 = await (await handle(post({}), db, html as any, 0)).json();
  assertEquals(r1.failed.length, 2);
  let calls = 0;
  const r2 = await (await handle(post({}), db, (() => { calls++; return Promise.resolve(new Response('', { status: 429 })); }) as any, 0)).json();
  assertEquals(calls, 1);
  assert(r2.stopped);
  assertEquals(rows.map((r) => r.storage_path), [null, null]);
});

Deno.test('a large original is asked for in phone size, a small one as it is', () => {
  assert(downloadUrl('https://commons.wikimedia.org/wiki/Special:FilePath/X.jpg', 3000).endsWith('?width=960'));
  assert(!downloadUrl('https://commons.wikimedia.org/wiki/Special:FilePath/X.jpg', 640).includes('width'));
});
