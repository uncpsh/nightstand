// 节假日：美国联邦假日（按规则推算）+ 中国主要节日（农历节日用系统自带的农历日历推算），可在设置里关掉或手动添加。
import type { DateStr, Settings, Stay } from './types';
import { addDays, fromUtc } from '../lib/dates';

export interface BuiltinHoliday { key: string; name: string; country: 'US' | 'CN' }
export const BUILTIN_HOLIDAYS: BuiltinHoliday[] = [
  { key: 'us-mlk', name: '马丁·路德·金纪念日', country: 'US' },
  { key: 'us-presidents', name: '总统日', country: 'US' },
  { key: 'us-memorial', name: '阵亡将士纪念日', country: 'US' },
  { key: 'us-juneteenth', name: '六月节', country: 'US' },
  { key: 'us-july4', name: '美国独立日', country: 'US' },
  { key: 'us-labor', name: '美国劳动节', country: 'US' },
  { key: 'us-columbus', name: '哥伦布日', country: 'US' },
  { key: 'us-veterans', name: '退伍军人节', country: 'US' },
  { key: 'us-thanksgiving', name: '感恩节', country: 'US' },
  { key: 'us-xmas', name: '圣诞到新年', country: 'US' },
  { key: 'cn-spring', name: '春节', country: 'CN' },
  { key: 'cn-qingming', name: '清明', country: 'CN' },
  { key: 'cn-labor', name: '五一', country: 'CN' },
  { key: 'cn-duanwu', name: '端午', country: 'CN' },
  { key: 'cn-midautumn', name: '中秋', country: 'CN' },
  { key: 'cn-national', name: '国庆', country: 'CN' },
];

const d = (y: number, m: number, day: number) => fromUtc(Date.UTC(y, m - 1, day));
function nthWeekday(y: number, m: number, wd: number, n: number): DateStr {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const day = 1 + ((wd - first + 7) % 7) + (n - 1) * 7;
  return d(y, m, day);
}
function lastWeekday(y: number, m: number, wd: number): DateStr {
  const last = new Date(Date.UTC(y, m, 0));
  const diff = (last.getUTCDay() - wd + 7) % 7;
  return fromUtc(last.getTime() - diff * 86400000);
}

const lunarCache = new Map<string, DateStr | null>();
let lunarFmt: Intl.DateTimeFormat | null | undefined;
/** Gregorian date of a Chinese-calendar month/day (non-leap) inside the given Gregorian window. */
function lunar(y: number, month: number, day: number, fromM: number, toM: number): DateStr | null {
  const key = `${y}-${month}-${day}`;
  if (lunarCache.has(key)) return lunarCache.get(key)!;
  if (lunarFmt === undefined) {
    try {
      lunarFmt = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
    } catch {
      lunarFmt = null;
    }
  }
  let found: DateStr | null = null;
  if (lunarFmt) {
    for (let t = Date.UTC(y, fromM - 1, 1); t <= Date.UTC(y, toM, 0); t += 86400000) {
      const parts = lunarFmt.formatToParts(new Date(t));
      const m = parts.find((p) => p.type === 'month')?.value;
      const dd = parts.find((p) => p.type === 'day')?.value;
      if (m === String(month) && dd === String(day)) { found = fromUtc(t); break; }
    }
  }
  lunarCache.set(key, found);
  return found;
}

export interface HolidayRange { key: string; name: string; start: DateStr; end: DateStr }

export function builtinRanges(y: number): HolidayRange[] {
  const out: HolidayRange[] = [];
  const mon = (k: string, n: string, mon: DateStr) => out.push({ key: k, name: n, start: addDays(mon, -2), end: mon });
  mon('us-mlk', '马丁·路德·金纪念日', nthWeekday(y, 1, 1, 3));
  mon('us-presidents', '总统日', nthWeekday(y, 2, 1, 3));
  mon('us-memorial', '阵亡将士纪念日', lastWeekday(y, 5, 1));
  out.push({ key: 'us-juneteenth', name: '六月节', start: d(y, 6, 19), end: d(y, 6, 19) });
  out.push({ key: 'us-july4', name: '美国独立日', start: d(y, 7, 3), end: d(y, 7, 5) });
  mon('us-labor', '美国劳动节', nthWeekday(y, 9, 1, 1));
  mon('us-columbus', '哥伦布日', nthWeekday(y, 10, 1, 2));
  out.push({ key: 'us-veterans', name: '退伍军人节', start: d(y, 11, 11), end: d(y, 11, 11) });
  const tg = nthWeekday(y, 11, 4, 4);
  out.push({ key: 'us-thanksgiving', name: '感恩节', start: addDays(tg, -1), end: addDays(tg, 3) });
  out.push({ key: 'us-xmas', name: '圣诞到新年', start: d(y, 12, 24), end: d(y + 1, 1, 1) });
  const cny = lunar(y, 1, 1, 1, 2);
  if (cny) out.push({ key: 'cn-spring', name: '春节', start: addDays(cny, -1), end: addDays(cny, 6) });
  out.push({ key: 'cn-qingming', name: '清明', start: d(y, 4, 4), end: d(y, 4, 6) });
  out.push({ key: 'cn-labor', name: '五一', start: d(y, 5, 1), end: d(y, 5, 5) });
  const dw = lunar(y, 5, 5, 5, 6);
  if (dw) out.push({ key: 'cn-duanwu', name: '端午', start: addDays(dw, -1), end: addDays(dw, 1) });
  const ma = lunar(y, 8, 15, 9, 10);
  if (ma) out.push({ key: 'cn-midautumn', name: '中秋', start: addDays(ma, -1), end: addDays(ma, 1) });
  out.push({ key: 'cn-national', name: '国庆', start: d(y, 10, 1), end: d(y, 10, 7) });
  return out;
}

export function activeRanges(years: number[], settings: Settings): HolidayRange[] {
  const off = new Set(settings.holidaysBuiltinOff);
  const out: HolidayRange[] = [];
  for (const y of years) for (const r of builtinRanges(y)) if (!off.has(r.key)) out.push(r);
  for (const c of settings.holidaysCustom) out.push({ key: c.id, name: c.name, start: c.start, end: c.end });
  return out;
}

/** nights are checkIn … checkOut-1 */
export function stayNightDates(s: Stay, nights: number): DateStr[] {
  const out: DateStr[] = [];
  for (let i = 0; i < Math.min(nights, 60); i++) out.push(addDays(s.checkIn, i));
  return out;
}

export function isWeekendStay(s: Stay, nights: number): boolean {
  if (s.approx) return false;
  return stayNightDates(s, nights).some((x) => {
    const wd = new Date(x + 'T00:00:00Z').getUTCDay();
    return wd === 5 || wd === 6;
  });
}

export function isHolidayStay(s: Stay, nights: number, settings: Settings): boolean {
  if (s.approx) return false;
  const dates = stayNightDates(s, nights);
  if (!dates.length) return false;
  const y = Number(s.checkIn.slice(0, 4));
  const ranges = activeRanges([y - 1, y, y + 1], settings);
  return dates.some((x) => ranges.some((r) => r.start <= x && x <= r.end));
}
