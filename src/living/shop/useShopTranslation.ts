import { useEffect, useState } from 'react';
import { translateBatch } from '@/hooks/useTranslateText';

// One answer per language and text for the session, so opening a product again costs nothing.
const cache = new Map<string, string>();
const keyOf = (language: string, text: string) => `${language}\u0000${text}`;

/**
 * Product text is stored in English. This gives the same texts in the farmer's language through the
 * app's translate service (numbers are kept exactly). While it is working, or if it fails, the stored
 * text is returned, so the screen is never empty. `translated` says whether anything was changed.
 */
export function useShopTranslation(texts: string[], language: string, enabled = true): { texts: string[]; translated: boolean; working: boolean } {
  const lang = (language || 'en').split('-')[0];
  const needed = enabled && lang !== 'en';
  const joined = texts.join('\u0001');
  const [, setTick] = useState(0);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!needed) return;
    const missing = Array.from(new Set(texts.filter((x) => x && !cache.has(keyOf(lang, x)))));
    if (missing.length === 0) return;
    let live = true;
    setWorking(true);
    translateBatch(missing, 'en', lang, { purpose: 'farm_advice' })
      .then((out) => {
        missing.forEach((source, i) => { if (typeof out[i] === 'string' && out[i]) cache.set(keyOf(lang, source), out[i]); });
      })
      .finally(() => { if (live) { setWorking(false); setTick((n) => n + 1); } });
    return () => { live = false; };
    // `joined` stands for the list of texts
  }, [joined, lang, needed]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!needed) return { texts, translated: false, working: false };
  const out = texts.map((x) => cache.get(keyOf(lang, x)) ?? x);
  return { texts: out, translated: out.some((x, i) => x !== texts[i]), working };
}
