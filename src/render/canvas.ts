// Canvas helpers shared by 结果卡 and 年度回顾 (1080×1440). System fonts only.
import { getPhotoData } from '../data/store';

export const W = 1080, H = 1440;
export const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Helvetica Neue", sans-serif';
export const font = (size: number, weight = 400) => `${weight} ${size}px ${FONT}`;

export interface Theme { glass: string; fg: string; fg2: string; line: string; pillBg: string; pillFg: string }
export const LIGHT: Theme = { glass: 'rgba(255,255,255,0.55)', fg: '#111111', fg2: 'rgba(17,17,17,0.6)', line: 'rgba(17,17,17,0.18)', pillBg: 'rgba(255,255,255,0.55)', pillFg: '#111111' };
export const DARK: Theme = { glass: 'rgba(0,0,0,0.35)', fg: '#FFFFFF', fg2: 'rgba(255,255,255,0.65)', line: 'rgba(255,255,255,0.22)', pillBg: 'rgba(0,0,0,0.35)', pillFg: '#FFFFFF' };
export const prefersDark = () => !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export async function loadPhoto(id: string, size: 'full' | 'thumb' = 'full'): Promise<HTMLImageElement | null> {
  const d = await getPhotoData(id);
  if (!d) return null;
  const url = URL.createObjectURL(size === 'full' ? d.full : d.thumb);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { return null; }
  return img;
}

export function drawCover(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const iw = (img as HTMLImageElement).naturalWidth || img.width, ih = (img as HTMLImageElement).naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** frosted glass: blur the already-drawn background inside a rounded rect, then tint it */
export function glass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, tint: string) {
  const src = ctx.canvas;
  const steps = [8, 32];
  let cur: HTMLCanvasElement = document.createElement('canvas');
  cur.width = Math.max(1, Math.round(w / steps[0]));
  cur.height = Math.max(1, Math.round(h / steps[0]));
  let c = cur.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(src, x, y, w, h, 0, 0, cur.width, cur.height);
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(w / steps[1]));
  small.height = Math.max(1, Math.round(h / steps[1]));
  const sc = small.getContext('2d')!;
  sc.imageSmoothingQuality = 'high';
  sc.drawImage(cur, 0, 0, small.width, small.height);
  const up = document.createElement('canvas');
  up.width = cur.width; up.height = cur.height;
  c = up.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(small, 0, 0, up.width, up.height);
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(up, x, y, w, h);
  ctx.fillStyle = tint;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + '…';
}

/** wrap into at most maxLines lines (CJK-friendly: breaks anywhere, prefers spaces for latin) */
export function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const lines: string[] = [];
  let rest = text;
  while (rest && lines.length < maxLines) {
    if (ctx.measureText(rest).width <= maxW) { lines.push(rest); rest = ''; break; }
    let i = 1;
    while (i < rest.length && ctx.measureText(rest.slice(0, i + 1)).width <= maxW) i++;
    const sp = rest.lastIndexOf(' ', i);
    const cut = sp > i * 0.6 && !/[㐀-鿿]/.test(rest.slice(sp - 1, sp + 1)) ? sp : i;
    lines.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest && lines.length) lines[lines.length - 1] = ellipsize(ctx, lines[lines.length - 1] + rest, maxW);
  return lines;
}

export function pill(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, t: Theme, size = 34, alignRight = false) {
  ctx.font = font(size, 600);
  const padX = size * 0.8, h = size * 2.1;
  const w = ctx.measureText(text).width + padX * 2;
  const px = alignRight ? x - w : x;
  glass(ctx, px, y, w, h, h / 2, t.pillBg);
  ctx.fillStyle = t.pillFg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + padX, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return w;
}

const ICONS: Record<string, string> = {
  check: 'M20 6 9 17l-5-5',
  up: 'm5 12 7-7 7 7M12 19V5',
  x: 'M18 6 6 18M6 6l12 12',
};
export function icon(ctx: CanvasRenderingContext2D, name: keyof typeof ICONS, x: number, y: number, size: number, color: string, stroke = 2.2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = stroke;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(ICONS[name]));
  ctx.restore();
}

export function canvasToPng(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('导出失败'))), 'image/png'));
}

export function newCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}
