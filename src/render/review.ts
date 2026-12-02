// §5.13 年度回顾图 1080×1440：照片拼贴背景 + 毛玻璃信息卡（含当年足迹缩略地图）
import { geoPath } from 'd3-geo';
import { loadMap } from '../data/geo';
import { mapRegionKey, type Derived } from '../data/logic';
import { hotelDisplayName } from '../data/match';
import { displayCover } from '../data/store';
import { yearNumbers } from '../data/stats';
import type { Hotel, ID, Settings } from '../data/types';
import { makeProjection } from '../ui/MapView';
import { pct } from '../lib/util';
import { DARK, H, LIGHT, W, drawCover, ellipsize, font, glass, loadPhoto, newCanvas, prefersDark, type Theme } from './canvas';

export async function renderYearReview(d: Derived, hotels: Record<ID, Hotel>, settings: Settings, year: number): Promise<HTMLCanvasElement> {
  const [c, ctx] = newCanvas();
  const y = yearNumbers(d, hotels, settings, year);
  // collage background
  const covers = Array.from(new Set(y.list.map((s) => displayCover(s)).filter(Boolean) as ID[])).slice(0, 6);
  const imgs = (await Promise.all(covers.map((id) => loadPhoto(id, 'full')))).filter(Boolean) as HTMLImageElement[];
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (imgs.length) {
    const n = imgs.length;
    const cols = n === 1 ? 1 : 2;
    const rows = Math.ceil(n / cols);
    const cw = W / cols, ch = H / rows;
    imgs.forEach((img, i) => {
      const r = Math.floor(i / cols), col = i % cols;
      const isLastOdd = n > 1 && n % 2 === 1 && i === n - 1;
      drawCover(ctx, img, isLastOdd ? 0 : col * cw, r * ch, isLastOdd ? W : cw, ch);
    });
  }
  const t: Theme = !imgs.length || prefersDark() ? DARK : LIGHT;

  const cx = 48, cw = W - 96, inner = cw - 112, x0 = cx + 56;
  const mapH = 380;
  const cardH = 56 + 150 + 28 + 120 + 36 + mapH + 36 + 52 + 52 + 48;
  const cy = H - 48 - cardH;
  glass(ctx, cx, cy, cw, cardH, 64, t.glass);

  let yy = cy + 56;
  ctx.textBaseline = 'top';
  ctx.fillStyle = t.fg;
  ctx.font = font(150, 700);
  ctx.fillText(String(year), x0 - 6, yy - 10);
  ctx.font = font(32, 500);
  ctx.fillStyle = t.fg2;
  const tag = 'Nightstand · 年度回顾';
  ctx.fillText(tag, cx + cw - 56 - ctx.measureText(tag).width, yy + 100);
  yy += 150 + 28;

  const nums: [number, string][] = [[y.hotels, '家酒店'], [y.nights, '晚'], [y.countries, '个国家/地区'], [y.cities, '座城市']];
  const colW = inner / 4;
  nums.forEach(([v, l], i) => {
    ctx.fillStyle = t.fg;
    ctx.font = font(76, 700);
    ctx.fillText(String(v), x0 + i * colW, yy);
    ctx.fillStyle = t.fg2;
    ctx.font = font(28, 400);
    ctx.fillText(l, x0 + i * colW, yy + 86);
  });
  yy += 120 + 36;

  // mini map
  const map = await loadMap();
  const visited = new Set(y.list.map((s) => mapRegionKey(hotels[s.hotelId])));
  const proj = makeProjection(inner, mapH);
  ctx.save();
  ctx.translate(x0, yy);
  const path = geoPath(proj, ctx);
  const off = t === DARK ? 'rgba(255,255,255,0.18)' : 'rgba(17,17,17,0.12)';
  for (const f of map.regions) {
    ctx.beginPath();
    path(f as any);
    ctx.fillStyle = visited.has(f.properties.key) ? t.fg : off;
    ctx.fill();
  }
  ctx.strokeStyle = t.fg2;
  ctx.lineWidth = 1;
  for (const f of map.cnline) { ctx.beginPath(); path(f as any); ctx.stroke(); }
  const seen = new Set<string>();
  for (const s of y.list) {
    const h = hotels[s.hotelId];
    if (h.lat == null || h.lng == null) continue;
    const k = `${h.lat},${h.lng}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const p = proj([h.lng, h.lat]);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p[0], p[1], 6, 0, Math.PI * 2);
    ctx.fillStyle = t === DARK ? '#000' : '#fff';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = t.fg;
    ctx.stroke();
  }
  ctx.restore();
  yy += mapH + 36;

  ctx.font = font(36, 600);
  ctx.fillStyle = t.fg;
  const rateTxt = y.rate.n ? `升级率 ${pct(y.rate.any / y.rate.n)}` : '升级率 —';
  ctx.fillText(rateTxt, x0, yy);
  ctx.font = font(28, 400);
  ctx.fillStyle = t.fg2;
  ctx.fillText(y.rate.n ? `  样本 ${y.rate.n}${y.rate.n < 5 ? ' · 样本少，仅供参考' : ''}` : '', x0 + ctx.measureText(rateTxt).width * (36 / 28) + 8, yy + 6);
  yy += 52;
  if (y.fav) {
    const fh = hotels[y.fav.hotelId];
    ctx.font = font(28, 400);
    ctx.fillStyle = t.fg2;
    ctx.fillText('最喜欢的一家', x0, yy + 6);
    ctx.font = font(36, 600);
    ctx.fillStyle = t.fg;
    ctx.fillText(ellipsize(ctx, `${hotelDisplayName(fh)} · ${y.fav.rating}/10`, inner - 190), x0 + 190, yy);
  }
  const acct = settings.accountName.trim();
  if (acct) {
    ctx.font = font(28, 500);
    ctx.fillStyle = t.fg2;
    const txt = '@' + acct.replace(/^@/, '');
    ctx.fillText(txt, cx + cw - 56 - ctx.measureText(txt).width, cy + cardH - 48 - 30);
  }
  ctx.textBaseline = 'alphabetic';
  return c;
}
