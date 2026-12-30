/**
 * The provider's visiting card as a picture (PNG), drawn on a canvas from the
 * app's own theme colours, so it can be sent, saved and printed. Nothing is
 * uploaded: the picture is made on the phone.
 */
export interface CardImageInput {
  name: string;
  area: string | null;
  /** Up to three lines: a service and its rate. */
  services: { title: string; rate: string }[];
  stars: string | null;
  scan: string;
  picture: string | null;
  qr: boolean[][] | null;
}

const W = 1080;
const H = 1350;

function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return `hsl(${value || fallback})`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** Breaks a text into at most `max` lines that fit the width; the last one ends with dots when there is more. */
function lines(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  const kept = out.slice(0, max);
  kept.forEach((value, i) => {
    let shown = value;
    const more = i === max - 1 && out.length > max;
    while (shown.length > 1 && ctx.measureText(shown + (more ? '…' : '')).width > width) shown = shown.slice(0, -1);
    kept[i] = more || shown !== value ? `${shown.trimEnd()}…` : shown;
  });
  return kept;
}

export async function drawProviderCard(input: CardImageInput): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  await document.fonts?.ready;
  const picture = input.picture ? await loadImage(input.picture) : null;
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const font = (size: number, weight: number) => { ctx.font = `${weight} ${size}px ${family}`; };
  const ink = token('--foreground', '0 0% 4%');
  const paper = token('--card', '0 0% 100%');
  const accent = token('--accent', '76 80% 56%');
  const primary = token('--primary', '98 58% 30%');

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  // name, area and stars
  ctx.fillStyle = token('--primary-foreground', '0 0% 100%');
  font(78, 800);
  let y = 130;
  for (const line of lines(ctx, input.name, W - 140, 2)) { ctx.fillText(line, 70, y); y += 96; }
  font(38, 600);
  if (input.area) { for (const line of lines(ctx, input.area, W - 140, 1)) ctx.fillText(line, 70, y - 14); y += 52; }
  if (input.stars) {
    font(38, 800);
    const w = ctx.measureText(input.stars).width + 56;
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.roundRect(70, y - 22, w, 66, 33); ctx.fill();
    ctx.fillStyle = token('--accent-foreground', '0 0% 4%');
    ctx.fillText(input.stars, 98, y + 25);
    y += 70;
  }

  // the picture fills what is left above the white part
  const bottom = 850;
  if (picture) {
    const room = bottom - y;
    const scale = Math.min((W - 160) / picture.width, room / picture.height);
    const w = picture.width * scale; const h = picture.height * scale;
    ctx.drawImage(picture, (W - w) / 2, y + (room - h) / 2, w, h);
  }

  // the white part: what he does, and the code to scan
  ctx.fillStyle = paper;
  ctx.beginPath(); ctx.roundRect(50, bottom + 20, W - 100, H - bottom - 70, 56); ctx.fill();
  const textWidth = input.qr ? 500 : W - 220;
  let ty = bottom + 100;
  for (const s of input.services.slice(0, 3)) {
    ctx.fillStyle = ink; font(40, 700);
    for (const line of lines(ctx, s.title, textWidth, 1)) ctx.fillText(line, 100, ty);
    ctx.fillStyle = primary; font(38, 800);
    for (const line of lines(ctx, s.rate, textWidth, 1)) ctx.fillText(line, 100, ty + 52);
    ty += 126;
  }
  if (input.qr) {
    const size = 330; const quiet = 4;
    const cell = Math.floor(size / (input.qr.length + quiet * 2));
    const side = cell * input.qr.length;
    const qx = W - 100 - side - 10; const qy = bottom + 70;
    // black on white whatever the theme: a scanner needs the contrast
    ctx.fillStyle = '#fff'; ctx.fillRect(qx - cell * quiet, qy - cell * quiet, side + cell * quiet * 2, side + cell * quiet * 2);
    ctx.fillStyle = '#000';
    input.qr.forEach((row, r) => row.forEach((on, c) => { if (on) ctx.fillRect(qx + c * cell, qy + r * cell, cell, cell); }));
    ctx.fillStyle = ink; font(30, 700); ctx.textAlign = 'center';
    lines(ctx, input.scan, side + 60, 2).forEach((line, i) => ctx.fillText(line, qx + side / 2, qy + side + 56 + i * 40));
    ctx.textAlign = 'start';
  }
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

/** Gives the picture to the phone's own share sheet, or saves it. False when neither worked. */
export async function shareOrSavePicture(blob: Blob, fileName: string): Promise<boolean> {
  const file = new File([blob], fileName, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return true;
    }
  } catch (e) {
    // closed by the person: nothing more to do
    if ((e as { name?: string }).name === 'AbortError') return true;
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}
