/**
 * Page guides for the helper robot.
 *
 * Each page lists the parts the helper points at, in order. `target` is a word in a
 * `data-guide` attribute on that page; a part that is not on screen right now (no land yet,
 * no task today, a closed section) is simply skipped. Words live in the language bundles under
 * `helper.guides.<page>.<target>.title|body`, and the page's own name under `helper.pages.<page>`.
 * Adding a page = add its `data-guide` words to the page and one entry here plus its text.
 */
export interface GuidePage { key: string; match: (pathname: string) => boolean; steps: string[] }

export const GUIDES: GuidePage[] = [
  { key: 'home', match: (p) => /^\/app\/?(home)?$/.test(p), steps: ['helper', 'land-picker', 'field', 'weather', 'advice', 'ask', 'dock', 'language'] },
  { key: 'day', match: (p) => /^\/app\/day\/?$/.test(p), steps: ['day-arc', 'week', 'task', 'full-schedule'] },
  { key: 'land', match: (p) => /^\/app\/land\/?$/.test(p), steps: ['land-picker', 'land-sky', 'land-crop', 'land-water', 'land-soil', 'land-actions'] },
  { key: 'all', match: (p) => /^\/app\/all\/?$/.test(p), steps: ['features', 'account'] },
  { key: 'market', match: (p) => /^\/app\/market\/?$/.test(p), steps: ['market-tabs', 'market-kind', 'market-crop', 'market-list'] },
  { key: 'weather', match: (p) => /^\/app\/weather\/?$/.test(p), steps: ['weather-now', 'weather-field', 'weather-hours', 'weather-week'] },
];

export function guideFor(pathname: string): GuidePage | null {
  return GUIDES.find((g) => g.match(pathname)) ?? null;
}

/** The element a step points at, or null when it is not on screen. */
export function guideTarget(target: string): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`[data-guide~="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
}
