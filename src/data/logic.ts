// Core rules (需求说明 §4). Pure functions over plain data so they are easy to reason about and test.
import type { DateStr, Hotel, ID, Settings, Stay, StayStatus, Trip } from './types';
import { addDays, diffDays, fmtYM, monthOf, yearOf } from '../lib/dates';
import { clamp } from '../lib/util';

export function stayNights(s: Stay): number {
  if (s.approx) return Math.max(0, Math.round(s.approxNights ?? 0));
  return Math.max(0, diffDays(s.checkIn, s.checkOut));
}

/** §4.1 — computed, never stored */
export function stayStatus(s: Stay, today: DateStr): StayStatus {
  if (s.cancelled) return 'cancelled';
  if (s.entry === 'backfill') return 'done';
  if (today < s.checkIn) return 'upcoming';
  if (s.checkIn <= today && today <= s.checkOut && !s.checkedOut) return 'active';
  return 'done';
}

/** nights already slept for an active stay (counts toward 总晚数) */
export function nightsSoFar(s: Stay, today: DateStr): number {
  return clamp(diffDays(s.checkIn, today), 0, stayNights(s));
}
/** X in 「第X晚」 */
export function nightIndex(s: Stay, today: DateStr): number {
  const n = Math.max(1, stayNights(s));
  return clamp(diffDays(s.checkIn, today) + 1, 1, n);
}

export const byDate = (a: Stay, b: Stay) =>
  a.checkIn < b.checkIn ? -1 : a.checkIn > b.checkIn ? 1 : a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;

export type StayKind =
  | { k: 'new'; n: number }
  | { k: 'upcomingNew'; n: number }
  | { k: 'revisit'; visit: number }
  | { k: 'backfill' }
  | { k: 'sample' };

export interface TripInfo {
  start: DateStr | null;
  end: DateStr | null;
  hotels: number;
  nights: number;
  stays: Stay[]; // all stays incl. cancelled, by date
  live: Stay[]; // non-cancelled
  year: number;
}

export interface Derived {
  status: Record<ID, StayStatus>;
  nights: Record<ID, number>;
  footprint: Stay[];
  active: Stay[]; // newest check-in first
  upcoming: Stay[];
  staysByHotel: Record<ID, Stay[]>;
  staysByTrip: Record<ID, Stay[]>;
  hotelNumber: Record<ID, number>;
  predicted: Record<ID, number>;
  newStayOf: Record<ID, ID>;
  kind: Record<ID, StayKind>;
  lockedL: number;
  gaps: number[];
  lockedHotels: Set<ID>;
  conflict: Set<ID>;
  maxNumber: number;
  numberedCount: number;
  trips: Record<ID, TripInfo>;
  totals: { countries: number; cities: number; hotels: number; nights: number };
}

export function isFootprint(s: Stay, st: StayStatus): boolean {
  // samples count toward the map and footprint totals so a new user doesn't see a wall of zeros;
  // they stay out of the 100-hotel numbering (see qualifying below)
  return !s.cancelled && (st === 'active' || st === 'done');
}

export function derive(
  hotels: Record<ID, Hotel>,
  stays: Record<ID, Stay>,
  trips: Record<ID, Trip>,
  settings: Settings,
  today: DateStr,
): Derived {
  const all = Object.values(stays).filter((s) => hotels[s.hotelId]).sort(byDate);
  const status: Record<ID, StayStatus> = {};
  const nights: Record<ID, number> = {};
  for (const s of all) {
    status[s.id] = stayStatus(s, today);
    nights[s.id] = stayNights(s);
  }
  const footprint = all.filter((s) => isFootprint(s, status[s.id]));
  const active = all.filter((s) => status[s.id] === 'active' && !s.sample).sort((a, b) => -byDate(a, b));
  const upcoming = all.filter((s) => status[s.id] === 'upcoming');

  const staysByHotel: Record<ID, Stay[]> = {};
  const staysByTrip: Record<ID, Stay[]> = {};
  for (const s of all) {
    (staysByHotel[s.hotelId] ||= []).push(s);
    if (s.tripId && trips[s.tripId]) (staysByTrip[s.tripId] ||= []).push(s);
  }

  // ---------- §4.4 numbering ----------
  const qualifying: Record<ID, Stay> = {};
  const upcomingFirst: Record<ID, Stay> = {};
  for (const hid of Object.keys(staysByHotel)) {
    const list = staysByHotel[hid].filter((s) => !s.sample && !s.cancelled);
    const q = list.find((s) => s.entry === 'live' && (status[s.id] === 'active' || status[s.id] === 'done'));
    const anchor = q ?? list.find((s) => s.entry === 'live' && status[s.id] === 'upcoming');
    if (!anchor) continue;
    const backfilledBefore = list.some((s) => s.entry === 'backfill' && byDate(s, anchor) < 0);
    const eligible = !backfilledBefore || settings.backfillCountsForNumber;
    if (!eligible) continue;
    if (q) qualifying[hid] = q;
    else upcomingFirst[hid] = anchor;
  }

  const hotelNumber: Record<ID, number> = {};
  const newStayOf: Record<ID, ID> = {};
  const lockedHotels = new Set<ID>();
  const usedLocked = new Set<number>();
  let lockedL = 0;
  for (const s of all) {
    if (s.sample || !s.xhs.locked || !s.xhs.lockedNumber) continue;
    const n = s.xhs.lockedNumber;
    lockedL = Math.max(lockedL, n);
    const cur = hotelNumber[s.hotelId];
    if (cur === undefined || n < cur) {
      hotelNumber[s.hotelId] = n;
      newStayOf[s.hotelId] = s.id;
    }
    lockedHotels.add(s.hotelId);
  }
  for (const n of Object.values(hotelNumber)) usedLocked.add(n);
  const gaps: number[] = [];
  for (let i = 1; i <= lockedL; i++) if (!usedLocked.has(i)) gaps.push(i);

  const rest = Object.entries(qualifying)
    .filter(([hid]) => !lockedHotels.has(hid))
    .sort((a, b) => byDate(a[1], b[1]));
  let n = lockedL;
  let lockedMaxDate = '';
  for (const hid of lockedHotels) {
    const s = stays[newStayOf[hid]];
    if (s && s.checkIn > lockedMaxDate) lockedMaxDate = s.checkIn;
  }
  const conflict = new Set<ID>();
  for (const [hid, s] of rest) {
    hotelNumber[hid] = ++n;
    newStayOf[hid] = s.id;
    if (lockedMaxDate && s.checkIn < lockedMaxDate) conflict.add(hid);
  }
  const maxNumber = n;
  const predicted: Record<ID, number> = {};
  const upcomingNewOf: Record<ID, ID> = {};
  let p = n;
  for (const [hid, s] of Object.entries(upcomingFirst).sort((a, b) => byDate(a[1], b[1]))) {
    predicted[hid] = ++p;
    upcomingNewOf[hid] = s.id;
  }

  // ---------- §4.5 kinds ----------
  const kind: Record<ID, StayKind> = {};
  for (const hid of Object.keys(staysByHotel)) {
    let visit = 0;
    for (const s of staysByHotel[hid]) {
      if (s.sample) { kind[s.id] = { k: 'sample' }; continue; }
      if (!s.cancelled) visit++;
      if (s.entry === 'backfill') kind[s.id] = { k: 'backfill' };
      else if (newStayOf[hid] === s.id) kind[s.id] = { k: 'new', n: hotelNumber[hid] };
      else if (upcomingNewOf[hid] === s.id) kind[s.id] = { k: 'upcomingNew', n: predicted[hid] };
      else kind[s.id] = { k: 'revisit', visit: Math.max(visit, 2) };
    }
  }

  // ---------- trips ----------
  const tripInfo: Record<ID, TripInfo> = {};
  for (const t of Object.values(trips)) {
    const list = (staysByTrip[t.id] || []).slice();
    const live = list.filter((s) => !s.cancelled);
    let start: DateStr | null = null, end: DateStr | null = null;
    for (const s of live) {
      if (!start || s.checkIn < start) start = s.checkIn;
      const out = s.approx ? addDays(s.checkIn, stayNights(s)) : s.checkOut;
      if (!end || out > end) end = out;
    }
    tripInfo[t.id] = {
      start, end, stays: list, live,
      hotels: new Set(live.map((s) => s.hotelId)).size,
      nights: live.reduce((a, s) => a + stayNights(s), 0),
      year: start ? yearOf(start) : yearOf(t.createdAt.slice(0, 10)),
    };
  }

  // ---------- §4.3 totals ----------
  const fpHotels = new Set<ID>(), countries = new Set<string>(), cities = new Set<string>();
  let totalNights = 0;
  for (const s of footprint) {
    const h = hotels[s.hotelId];
    fpHotels.add(h.id);
    if (h.country) countries.add(h.country);
    cities.add(cityKey(h));
    totalNights += status[s.id] === 'active' ? nightsSoFar(s, today) : nights[s.id];
  }

  return {
    status, nights, footprint, active, upcoming, staysByHotel, staysByTrip,
    hotelNumber, predicted, newStayOf, kind, lockedL, gaps, lockedHotels, conflict, maxNumber,
    numberedCount: Object.keys(hotelNumber).length,
    trips: tripInfo,
    totals: { countries: countries.size, cities: cities.size, hotels: fpHotels.size, nights: totalNights },
  };
}

export function cityKey(h: Hotel): string {
  return h.cityId || `${h.country}:${h.cityName}`;
}

/** regionKey used by the map: US → state, mainland China → province, everything else → country */
export function mapRegionKey(h: Hotel): string {
  if ((h.country === 'US' || h.country === 'CN') && h.stateCode) return h.stateCode;
  return h.country;
}

export function overlaps(aIn: DateStr, aOut: DateStr, bIn: DateStr, bOut: DateStr): boolean {
  return aIn < bOut && bIn < aOut;
}

/** §4.7 trips whose range ±2 days overlaps the given dates */
export function recommendTrips(d: Derived, trips: Record<ID, Trip>, checkIn: DateStr, checkOut: DateStr): Trip[] {
  const out: { t: Trip; dist: number }[] = [];
  for (const t of Object.values(trips)) {
    const info = d.trips[t.id];
    if (!info?.start || !info.end) continue;
    if (overlaps(addDays(info.start, -2), addDays(info.end, 2), checkIn, checkOut || addDays(checkIn, 1))) {
      out.push({ t, dist: Math.abs(diffDays(info.start, checkIn)) });
    }
  }
  return out.sort((a, b) => a.dist - b.dist).map((x) => x.t);
}

export function defaultTripName(checkIn: DateStr, cityNames: string[]): string {
  const cities = Array.from(new Set(cityNames.filter(Boolean))).slice(0, 3).join('');
  return `${yearOf(checkIn)}年${monthOf(checkIn)}月${cities ? '·' + cities : ''}`;
}

export function stayDateLabel(s: Stay): string {
  if (s.approx) return `${fmtYM(s.checkIn)}（大概）`;
  return '';
}
