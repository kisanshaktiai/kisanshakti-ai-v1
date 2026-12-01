/**
 * A crop stage name from the database in the farmer's language.
 *
 * Stage names arrive as codes or English words (`germination`, `grand_growth`,
 * `WHEAT_CRI`). Words with a `schedule.graphical.stages.*` entry are translated;
 * other words are shown with spaces instead of underscores. Upper-case codes and
 * empty names give null, so the caller can show its own fallback.
 */
export function localizeStageLabel(
  label: string | null | undefined,
  t: (key: string) => string,
  exists: (key: string) => boolean,
): string | null {
  if (!label || /^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(label)) return null;
  const norm = label.toLowerCase().trim().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
  const key = `schedule.graphical.stages.${norm}`;
  if (norm && exists(key)) return t(key);
  return /_/.test(label) ? label.replace(/_+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : label;
}
