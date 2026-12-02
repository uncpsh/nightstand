// §4.9 花费与价值. Everything is computed in USD using the stay's own fx snapshot.
import { CUR_SYMBOL } from './constants';
import type { Currency, FxTable, Hotel, Settings, Stay } from './types';
import { fmtNum } from '../lib/util';

export function toUSD(amount: number, cur: Currency, fx: FxTable): number {
  return amount * (fx[cur]?.usd ?? 0);
}
export function toCNY(amount: number, cur: Currency, fx: FxTable): number {
  return amount * (fx[cur]?.cny ?? 0);
}
export function pointValueCents(h: Hotel, settings: Settings): number | null {
  if (h.group === 'hyatt') return settings.pointValue.hyatt;
  if (h.group === 'hilton') return settings.pointValue.hilton;
  return null;
}
export function pointsUSD(points: number, h: Hotel, settings: Settings): number | null {
  const c = pointValueCents(h, settings);
  return c == null ? null : (points * c) / 100;
}

export interface NightCost {
  kind: 'cash' | 'points' | 'pointsCash' | 'cert' | 'collab';
  usdPerNight: number | null; // null when not computable (cert/collab, or missing numbers)
  pointsPerNight: number | null;
  totalUSD: number | null;
}

export function nightCost(s: Stay, h: Hotel, settings: Settings, nights: number): NightCost | null {
  const r = s.review;
  if (!r.payment) return null;
  const n = Math.max(1, nights);
  const cash = r.cashTotal != null ? toUSD(r.cashTotal, r.currency, r.fx) : null;
  const pts = r.points != null ? pointsUSD(r.points, h, settings) : null;
  switch (r.payment) {
    case 'cash':
      return { kind: 'cash', usdPerNight: cash != null ? cash / n : null, pointsPerNight: null, totalUSD: cash };
    case 'points':
      return { kind: 'points', usdPerNight: pts != null ? pts / n : null, pointsPerNight: r.points != null ? r.points / n : null, totalUSD: pts };
    case 'pointsCash': {
      const total = cash != null && pts != null ? cash + pts : null;
      return { kind: 'pointsCash', usdPerNight: total != null ? total / n : null, pointsPerNight: r.points != null ? r.points / n : null, totalUSD: total };
    }
    default:
      return { kind: r.payment, usdPerNight: null, pointsPerNight: null, totalUSD: null };
  }
}

/** 升级省了多少 =（升级房型每晚标价 − 原房型每晚标价）× 晚数, ≥ 0, only when both are filled */
export function upgradeSavingsUSD(s: Stay, nights: number): number | null {
  const r = s.review;
  if (r.origRate == null || r.upgradedRate == null) return null;
  const d = toUSD(r.upgradedRate, r.upgradedRateCurrency, r.fx) - toUSD(r.origRate, r.origRateCurrency, r.fx);
  return Math.max(0, d) * Math.max(0, nights);
}

/** 权益价值 = Σ 估值 × 兑现情况（早餐按人数 × 晚数） */
export function benefitsUSD(s: Stay, h: Hotel, settings: Settings, nights: number): number {
  const list = h.group === 'hyatt' ? settings.benefits.hyatt : h.group === 'hilton' ? settings.benefits.hilton : [];
  let sum = 0;
  for (const b of list) {
    if (!s.review.benefits[b.id]) continue;
    if (b.kind === 'breakfast') sum += b.value * Math.max(1, s.review.breakfastPeople ?? 1) * Math.max(1, nights);
    else sum += b.value;
  }
  return sum;
}

export function fmtCur(amount: number, cur: Currency): string {
  const digits = cur === 'USD' || cur === 'EUR' || cur === 'SGD' ? (amount < 100 && amount % 1 !== 0 ? 0 : 0) : 0;
  return `${CUR_SYMBOL[cur]}${fmtNum(Math.round(amount), digits)}`;
}

/** USD → the user's display currency (current settings rate) */
export function fmtDisplay(usd: number, settings: Settings): string {
  if (settings.displayCurrency === 'CNY') return fmtCur(usd * settings.fx.USD.cny, 'CNY');
  return fmtCur(usd, 'USD');
}

/** §5.10 金额格式 for the result card */
export function cardAmountText(s: Stay, h: Hotel, settings: Settings, nights: number, showPointsValue: boolean): string {
  const r = s.review;
  const n = Math.max(1, nights);
  switch (r.payment) {
    case 'cash': {
      if (r.cashTotal == null) return '';
      const per = r.cashTotal / n;
      const main = `${fmtCur(per, r.currency)}/晚`;
      if (r.currency === 'CNY') return main;
      return `${main}（约${fmtCur(toCNY(per, r.currency, r.fx), 'CNY')}）`;
    }
    case 'points': {
      if (r.points == null) return '';
      const per = r.points / n;
      const main = `${fmtNum(Math.round(per))}分/晚`;
      const usd = pointsUSD(per, h, settings);
      if (!showPointsValue || usd == null) return main;
      return `${main}（约${fmtCur(usd * r.fx.USD.cny, 'CNY')}）`;
    }
    case 'pointsCash': {
      const pts = r.points != null ? `${fmtNum(Math.round(r.points / n))}分` : '';
      const cash = r.cashTotal != null ? fmtCur(r.cashTotal / n, r.currency) : '';
      return `${[pts, cash].filter(Boolean).join('+')}/晚`;
    }
    case 'cert':
      return '免费房券';
    case 'collab':
      return r.origRate != null ? `合作入住（门市价 ${fmtCur(r.origRate, r.origRateCurrency)}/晚）` : '合作入住';
    default:
      return '';
  }
}
