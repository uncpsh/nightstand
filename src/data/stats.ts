// §4.10 升级统计、§5.12 统计页的所有计算
import { ASIA_REGIONS, ATTEMPTS, SUITE_RESULTS, UPGRADED_RESULTS } from './constants';
import { isHolidayStay, isWeekendStay } from './holidays';
import { cityKey, nightsSoFar, type Derived } from './logic';
import { localToday } from '../lib/dates';
import { benefitsUSD, nightCost, upgradeSavingsUSD } from './money';
import type { Hotel, ID, Settings, Stay } from './types';
import { yearOf } from '../lib/dates';

export interface Rate { n: number; any: number; suite: number; free: number }
export const hasUpgrade = (s: Stay) => UPGRADED_RESULTS.includes(s.review.result);

export function rateOf(list: Stay[]): Rate {
  const withResult = list.filter((s) => s.review.result);
  let any = 0, suite = 0, free = 0;
  for (const s of withResult) {
    if (hasUpgrade(s)) {
      any++;
      if (s.review.reason !== 'paid') free++;
    }
    if (SUITE_RESULTS.includes(s.review.result)) suite++;
  }
  return { n: withResult.length, any, suite, free };
}

export function statsBase(d: Derived, settings: Settings, opt?: { includeBackfill?: boolean; includeCollab?: boolean }) {
  const inclB = opt?.includeBackfill ?? settings.statsIncludeBackfill;
  const inclC = opt?.includeCollab ?? settings.statsIncludeCollab;
  return d.footprint.filter((s) => (inclB || s.entry !== 'backfill') && (inclC || s.review.payment !== 'collab'));
}

export function computeStats(d: Derived, hotels: Record<ID, Hotel>, settings: Settings) {
  const fp = d.footprint;
  // 1. 足迹
  const perYear = new Map<number, Set<ID>>();
  for (const s of fp) {
    const y = yearOf(s.checkIn);
    if (!perYear.has(y)) perYear.set(y, new Set());
    perYear.get(y)!.add(s.hotelId);
  }
  const years = Array.from(perYear.keys()).sort((a, b) => a - b);
  const cityCount = new Map<string, { name: string; n: number; nights: number }>();
  for (const s of fp) {
    const h = hotels[s.hotelId];
    const k = cityKey(h);
    const c = cityCount.get(k) ?? { name: h.cityName, n: 0, nights: 0 };
    c.n++;
    c.nights += d.nights[s.id] ?? 0;
    cityCount.set(k, c);
  }
  const topCities = Array.from(cityCount.values()).sort((a, b) => b.n - a.n || b.nights - a.nights).slice(0, 3);
  const longest = fp.slice().sort((a, b) => (d.nights[b.id] ?? 0) - (d.nights[a.id] ?? 0))[0];

  // 3. 品牌
  const brandsVisited = new Set(fp.map((s) => hotels[s.hotelId].brand).filter(Boolean));

  // 4. 升级实测
  const base = statsBase(d, settings);
  const overall = rateOf(base);
  const byStatus = {
    globalist: rateOf(base.filter((s) => s.review.memberStatus === 'hyatt_globalist')),
    hiltonGold: rateOf(base.filter((s) => s.review.memberStatus === 'hilton_gold')),
    none: rateOf(base.filter((s) => !s.review.memberStatus || s.review.memberStatus === 'none')),
  };
  const byMethod = ATTEMPTS.map((a) => ({ id: a.id, label: a.label, rate: rateOf(base.filter((s) => s.review.attempts.includes(a.id))) }));
  const us = rateOf(base.filter((s) => hotels[s.hotelId].region === 'us'));
  const asia = rateOf(base.filter((s) => ASIA_REGIONS.includes(hotels[s.hotelId].region)));
  const exact = base.filter((s) => !s.approx);
  const weekend = rateOf(exact.filter((s) => isWeekendStay(s, d.nights[s.id] ?? 0)));
  const weekday = rateOf(exact.filter((s) => !isWeekendStay(s, d.nights[s.id] ?? 0)));
  const holiday = rateOf(exact.filter((s) => isHolidayStay(s, d.nights[s.id] ?? 0, settings)));
  const nonHoliday = rateOf(exact.filter((s) => !isHolidayStay(s, d.nights[s.id] ?? 0, settings)));

  // 5. 邮件实验
  const email = (['A', 'B', 'C'] as const).map((t) => {
    const sent = base.filter((s) => s.review.email.sent && s.review.email.template === t);
    return { t, sent: sent.length, success: sent.filter(hasUpgrade).length, replied: sent.filter((s) => s.review.email.replied).length };
  });

  // 6. 花费与价值
  const spend: Record<'cash' | 'points' | 'pointsCash', { usd: number; nights: number; n: number; points: number }> = {
    cash: { usd: 0, nights: 0, n: 0, points: 0 },
    points: { usd: 0, nights: 0, n: 0, points: 0 },
    pointsCash: { usd: 0, nights: 0, n: 0, points: 0 },
  };
  let certN = 0, collabN = 0, pointsUsed = 0, benefitTotal = 0, savedTotal = 0;
  const spendBase = statsBase(d, settings, { includeCollab: true });
  for (const s of spendBase) {
    const h = hotels[s.hotelId];
    const nights = d.nights[s.id] ?? 0;
    const p = s.review.payment;
    if (p === 'cert') certN++;
    if (p === 'collab') collabN++;
    if ((p === 'points' || p === 'pointsCash') && s.review.points) pointsUsed += s.review.points;
    const c = nightCost(s, h, settings, nights);
    if (c && (c.kind === 'cash' || c.kind === 'points' || c.kind === 'pointsCash') && c.totalUSD != null && nights > 0) {
      spend[c.kind].usd += c.totalUSD;
      spend[c.kind].nights += nights;
      spend[c.kind].n++;
    }
    if (p !== 'collab' || settings.statsIncludeCollab) {
      benefitTotal += benefitsUSD(s, h, settings, nights);
      savedTotal += upgradeSavingsUSD(s, nights) ?? 0;
    }
  }

  // 7. 小红书
  const published = fp.filter((s) => s.xhs.status === 'published');
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const xhs = {
    count: published.length,
    avgLikes: avg(published.map((s) => s.xhs.likes)),
    avgSaves: avg(published.map((s) => s.xhs.saves)),
    top: published.filter((s) => s.xhs.saves != null).sort((a, b) => (b.xhs.saves ?? 0) - (a.xhs.saves ?? 0)).slice(0, 3),
  };

  return {
    perYear: years.map((y) => ({ y, n: perYear.get(y)!.size })),
    topCities, longest, brandsVisited,
    overall, byStatus, byMethod, us, asia, weekend, weekday, holiday, nonHoliday,
    email, spend, certN, collabN, pointsUsed, benefitTotal, savedTotal, xhs,
  };
}

/** 年度回顾用：某一年的数字 */
export function yearNumbers(d: Derived, hotels: Record<ID, Hotel>, settings: Settings, year: number) {
  const list = d.footprint.filter((s) => yearOf(s.checkIn) === year);
  const hs = new Set(list.map((s) => s.hotelId));
  const countries = new Set(list.map((s) => hotels[s.hotelId].country));
  const cities = new Set(list.map((s) => cityKey(hotels[s.hotelId])));
  const today = localToday();
  const nights = list.reduce((a, s) => a + (d.status[s.id] === 'active' ? nightsSoFar(s, today) : d.nights[s.id] ?? 0), 0);
  const rate = rateOf(statsBase(d, settings).filter((s) => yearOf(s.checkIn) === year));
  const fav = list.filter((s) => s.rating != null).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (a.checkIn < b.checkIn ? 1 : -1))[0];
  return { list, hotels: hs.size, countries: countries.size, cities: cities.size, nights, rate, fav };
}
