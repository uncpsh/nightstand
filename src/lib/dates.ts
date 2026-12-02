// All calendar dates are 'YYYY-MM-DD' strings. Arithmetic is done in UTC so DST/timezones never shift a day.
import type { DateStr } from '../data/types';

const pad = (n: number) => String(n).padStart(2, '0');

export function localToday(d = new Date()): DateStr {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function isValidDate(s: string | null | undefined): s is DateStr {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(utc(s));
}
export function utc(s: DateStr): number {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
export function fromUtc(t: number): DateStr {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function addDays(s: DateStr, n: number): DateStr {
  return fromUtc(utc(s) + n * 86400000);
}
export function diffDays(a: DateStr, b: DateStr): number {
  return Math.round((utc(b) - utc(a)) / 86400000);
}
export function weekday(s: DateStr): number {
  return new Date(utc(s)).getUTCDay(); // 0 Sun … 6 Sat
}
export const yearOf = (s: DateStr) => Number(s.slice(0, 4));
export const monthOf = (s: DateStr) => Number(s.slice(5, 7));
export const dayOf = (s: DateStr) => Number(s.slice(8, 10));

/** ISO time with the phone's local offset, e.g. 2026-12-02T15:02:00-05:00 */
export function nowISO(d = new Date()): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`
  );
}
/** HH:MM as written in the ISO string (the local time when it was recorded) */
export function isoClock(iso: string): string {
  const m = iso.match(/T(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : '';
}
export function isoDate(iso: string): DateStr {
  return iso.slice(0, 10);
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export const weekdayLabel = (s: DateStr) => WEEK[weekday(s)];

export function fmtMD(s: DateStr): string {
  return `${monthOf(s)}月${dayOf(s)}日`;
}
export function fmtYMD(s: DateStr): string {
  return `${yearOf(s)}年${monthOf(s)}月${dayOf(s)}日`;
}
export function fmtYM(s: DateStr): string {
  return `${yearOf(s)}年${monthOf(s)}月`;
}
export function fmtDot(s: DateStr): string {
  return `${yearOf(s)}.${pad(monthOf(s))}.${pad(dayOf(s))}`;
}
/** '2026年3月14日–16日' / '2026年3月30日–4月2日' / '2025年12月30日–2026年1月2日' */
export function fmtRange(a: DateStr, b: DateStr, withYear = true): string {
  const ya = yearOf(a), yb = yearOf(b);
  const left = withYear ? fmtYMD(a) : fmtMD(a);
  if (ya !== yb) return `${left}–${fmtYMD(b)}`;
  if (monthOf(a) === monthOf(b)) return `${left}–${dayOf(b)}日`;
  return `${left}–${fmtMD(b)}`;
}
export function fmtShortRange(a: DateStr, b: DateStr): string {
  if (yearOf(a) !== yearOf(b)) return `${fmtDot(a)}–${fmtDot(b)}`;
  return `${fmtDot(a)}–${pad(monthOf(b))}.${pad(dayOf(b))}`;
}
export function relTime(iso: string | null): string {
  if (!iso) return '从未';
  const t = Date.parse(iso);
  if (isNaN(t)) return '从未';
  const s = (Date.now() - t) / 1000;
  if (s < 60) return '刚刚';
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `${d} 天前`;
  return fmtYMD(localToday(new Date(t)));
}
