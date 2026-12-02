// §5.10 结果卡 1080×1440
import { REASONS, RESULTS } from '../data/constants';
import { cardAmountText } from '../data/money';
import type { StayKind } from '../data/logic';
import type { Hotel, ID, Settings, Stay } from '../data/types';
import { hotelDisplayName } from '../data/match';
import { DARK, H, LIGHT, W, drawCover, ellipsize, font, glass, icon, loadPhoto, newCanvas, pill, prefersDark, wrap, type Theme } from './canvas';

export interface CardInput {
  stay: Stay;
  hotel: Hotel;
  kind: StayKind | undefined;
  nights: number;
  settings: Settings;
  bgPhotoId: ID | null;
  showPointsValue: boolean;
}

export function upgradeLine(s: Stay): { icon: 'check' | 'up' | 'x' | null; text: string } {
  const r = s.review.result;
  if (!r) return { icon: null, text: '' };
  const reason = REASONS.find((x) => x.id === s.review.reason)?.card;
  if (r === 'none' || r === 'downgrade') return { icon: 'x', text: r === 'none' ? '没升级' : '降级或出了问题' };
  const label = r === 'minor' ? '小升级' : r === 'pending' ? '已升级' : RESULTS.find((x) => x.id === r)!.short;
  return { icon: r === 'minor' ? 'up' : 'check', text: [label, reason].filter(Boolean).join(' · ') };
}

export async function renderResultCard(inp: CardInput): Promise<HTMLCanvasElement> {
  const [c, ctx] = newCanvas();
  const img = inp.bgPhotoId ? await loadPhoto(inp.bgPhotoId, 'full') : null;
  if (img) drawCover(ctx, img, 0, 0, W, H);
  else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
  const t: Theme = !img || prefersDark() ? DARK : LIGHT;
  const { stay: s, hotel: h, kind } = inp;

  // top pills
  const pad = 56;
  if (kind?.k === 'new') pill(ctx, pad, pad, `第${kind.n}家`, t, 36);
  else if (kind?.k === 'revisit') pill(ctx, pad, pad, '回访', t, 36);
  if (s.review.payment === 'collab') pill(ctx, W - pad, pad, '合作', t, 36, true);

  // rows
  const rows: { label: string; value: string; icon?: 'check' | 'up' | 'x' | null }[] = [];
  if (s.review.bookedRoom) rows.push({ label: '订了', value: s.review.bookedRoom });
  const amt = cardAmountText(s, h, inp.settings, inp.nights, inp.showPointsValue);
  if (amt) rows.push({ label: '实付', value: amt });
  if (s.finalRoom) rows.push({ label: '住到', value: s.finalRoom });
  const up = upgradeLine(s);
  if (up.text) rows.push({ label: '升级', value: up.text, icon: up.icon });

  // measure the info card
  const cx = 48, cw = W - 96, inner = cw - 112;
  ctx.font = font(68, 700);
  const name = hotelDisplayName(h);
  const city = h.cityName;
  const nameLines = wrap(ctx, name, inner, 2);
  ctx.font = font(36, 500);
  const cityW = ctx.measureText(`· ${city}`).width;
  ctx.font = font(68, 700);
  const lastW = ctx.measureText(nameLines[nameLines.length - 1]).width;
  const cityInline = city && lastW + 20 + cityW <= inner;
  const nameH = nameLines.length * 82 + (city && !cityInline ? 52 : 0);
  const rowH = 76;
  const cardH = 64 + nameH + (rows.length ? 40 + 2 + 32 + rows.length * rowH : 0) + 70 + 40;
  const cy = H - 48 - cardH;
  glass(ctx, cx, cy, cw, cardH, 64, t.glass);

  let y = cy + 64;
  ctx.fillStyle = t.fg;
  ctx.textBaseline = 'top';
  ctx.font = font(68, 700);
  nameLines.forEach((ln, i) => ctx.fillText(ln, cx + 56, y + i * 82));
  if (city) {
    ctx.font = font(36, 500);
    ctx.fillStyle = t.fg2;
    if (cityInline) ctx.fillText(`· ${city}`, cx + 56 + lastW + 20, y + (nameLines.length - 1) * 82 + 24);
    else ctx.fillText(ellipsize(ctx, city, inner), cx + 56, y + nameLines.length * 82 + 8);
  }
  y += nameH;
  if (rows.length) {
    y += 40;
    ctx.fillStyle = t.line;
    ctx.fillRect(cx + 56, y, inner, 2);
    y += 2 + 32;
    for (const r of rows) {
      ctx.font = font(32, 400);
      ctx.fillStyle = t.fg2;
      ctx.fillText(r.label, cx + 56, y + 8);
      let vx = cx + 56 + 110;
      if (r.icon) {
        icon(ctx, r.icon, vx, y + 4, 40, t.fg, 2.6);
        vx += 54;
      }
      ctx.font = font(40, 600);
      ctx.fillStyle = t.fg;
      ctx.fillText(ellipsize(ctx, r.value, cx + cw - 56 - vx), vx, y + 2);
      y += rowH;
    }
  }
  // @账号名
  const acct = inp.settings.accountName.trim();
  if (acct) {
    ctx.font = font(30, 500);
    ctx.fillStyle = t.fg2;
    const txt = '@' + acct.replace(/^@/, '');
    ctx.fillText(txt, cx + cw - 56 - ctx.measureText(txt).width, cy + cardH - 40 - 36);
  }
  ctx.textBaseline = 'alphabetic';
  return c;
}
