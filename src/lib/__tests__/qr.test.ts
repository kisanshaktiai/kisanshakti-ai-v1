import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import { qrMatrix } from '../qr';

function scan(text: string): string | null {
  const m = qrMatrix(text);
  if (!m) return null;
  const quiet = 4; const px = 4; const size = (m.length + quiet * 2) * px;
  const image = new Uint8ClampedArray(size * size * 4).fill(255);
  m.forEach((row, y) => row.forEach((on, x) => {
    if (!on) return;
    for (let a = 0; a < px; a++) for (let b = 0; b < px; b++) {
      const i = (((y + quiet) * px + a) * size + (x + quiet) * px + b) * 4;
      image[i] = image[i + 1] = image[i + 2] = 0;
    }
  }));
  return jsQR(image, size, size)?.data ?? null;
}

describe('QR code of a link', () => {
  it('is read back by a scanner in every size it can make', () => {
    for (const length of [5, 14, 26, 42, 62, 84, 106, 122, 152, 180, 213]) {
      const text = `https://example.test/${'a1-b2_c3/'.repeat(30)}`.slice(0, length);
      expect(scan(text)).toBe(text);
    }
  });
  it('gives nothing for a text that does not fit', () => {
    expect(qrMatrix('x'.repeat(214))).toBeNull();
  });
});
