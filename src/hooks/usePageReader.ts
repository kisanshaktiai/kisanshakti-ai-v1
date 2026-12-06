import { useCallback, useContext } from 'react';
import { ScrollContext } from '@/components/layout/ScrollContext';

const MAX_CHARS = 1500;
const MIN_CHARS = 2;

/**
 * The text a farmer can see on the page right now, in reading order, ready to be spoken.
 * Shared by the speaker button and the helper robot so both read the same thing.
 */
export function usePageReader() {
  const mainRef = useContext(ScrollContext);
  return useCallback((): string => {
    const root = mainRef?.current;
    if (!root) return '';

    const rootRect = root.getBoundingClientRect();
    // Include cards/buttons too — Home wraps titles in <button>.
    const SELECTOR =
      'h1, h2, h3, h4, h5, p, li, [role="heading"], [data-tts], button, a';
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(SELECTOR));
    const seen = new Set<string>();
    const parts: string[] = [];
    let total = 0;

    for (const el of nodes) {
      if (el.getAttribute('aria-hidden') === 'true') continue;
      if (el.closest('[data-tts-skip="true"]')) continue;
      if (el.closest('header')) continue; // skip global app header itself

      const style = window.getComputedStyle(el);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.opacity === '0'
      )
        continue;

      // Visibility check relative to the actual scroll container, not offset parent.
      const r = el.getBoundingClientRect();
      if (r.height === 0 || r.width === 0) continue;
      if (r.bottom < rootRect.top || r.top > rootRect.bottom) continue;

      // Use innerText so we get rendered text and skip hidden children.
      const raw = (el.innerText || el.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!raw || raw.length < MIN_CHARS) continue;
      // Skip pure numeric / icon-only blobs
      if (/^[\d\s.,:%°/+\-]+$/.test(raw)) continue;
      // Skip if a parent already contributed this exact text
      if (seen.has(raw)) continue;

      // Avoid duplicating: if any already-collected part contains this text
      // (e.g., parent <p> already added, child <span> would repeat).
      let isSubset = false;
      for (const existing of seen) {
        if (existing.includes(raw)) {
          isSubset = true;
          break;
        }
      }
      if (isSubset) continue;

      seen.add(raw);
      parts.push(raw);
      total += raw.length + 2;
      if (total >= MAX_CHARS) break;
    }

    let out = parts.join('. ');
    if (out.length > MAX_CHARS) {
      // Cut at last sentence boundary before the cap.
      const slice = out.slice(0, MAX_CHARS);
      const lastStop = Math.max(
        slice.lastIndexOf('. '),
        slice.lastIndexOf('। '), // Devanagari full stop
        slice.lastIndexOf('? '),
        slice.lastIndexOf('! ')
      );
      out = lastStop > 200 ? slice.slice(0, lastStop + 1) : slice;
    }
    return out;
  }, [mainRef]);
}
