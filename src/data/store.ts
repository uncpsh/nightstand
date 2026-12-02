// In-memory mirror of IndexedDB (signals) + write-through mutations.
import { batch, computed, signal } from '@preact/signals';
import { db } from './db';
import { DATA_VERSION } from './constants';
import { defaultSettings, emptyReview, emptyXhs, normalizeSettings, normalizeStay } from './defaults';
import { derive } from './logic';
import type {
  Group, Hotel, ID, Note, PhotoData, PhotoMeta, QuickUpgrade, Settings, Stay, Trip, UpgradeResult,
} from './types';
import { localToday, nowISO } from '../lib/dates';
import { uid } from '../lib/util';

export const ready = signal(false);
export const hotelsS = signal<Record<ID, Hotel>>({});
export const tripsS = signal<Record<ID, Trip>>({});
export const staysS = signal<Record<ID, Stay>>({});
export const notesS = signal<Record<ID, Note>>({});
export const photosS = signal<Record<ID, PhotoMeta>>({});
export const settingsS = signal<Settings>(defaultSettings());
export const todayS = signal(localToday());

export const D = computed(() => derive(hotelsS.value, staysS.value, tripsS.value, settingsS.value, todayS.value));

const toMap = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x])) as Record<string, T>;

export async function loadAll() {
  const [h, t, s, n, p, st] = await Promise.all([
    db.hotels.toArray(), db.trips.toArray(), db.stays.toArray(), db.notes.toArray(), db.photos.toArray(), db.settings.toArray(),
  ]);
  let settings = normalizeSettings(st[0]);
  settings = await migrate(settings);
  if (!st[0] || st[0].dataVersion !== settings.dataVersion) await db.settings.put(settings);
  batch(() => {
    hotelsS.value = toMap(h);
    tripsS.value = toMap(t);
    staysS.value = toMap(s.map((x) => normalizeStay(x, settings)));
    notesS.value = toMap(n);
    photosS.value = toMap(p);
    settingsS.value = settings;
    ready.value = true;
  });
}

/** App-level data migrations, keyed by settings.dataVersion. Add steps here when the model changes. */
async function migrate(settings: Settings): Promise<Settings> {
  let v = settings.dataVersion || 1;
  // Example for future versions:
  // if (v < 2) { await db.stays.toCollection().modify((s) => { ... }); v = 2; }
  return { ...settings, dataVersion: Math.max(v, DATA_VERSION) };
}

export function refreshToday() {
  const t = localToday();
  if (t !== todayS.value) todayS.value = t;
}

// ---------------- generic writes ----------------
let settingsTimer: number | undefined;
function markChanged() {
  const s = settingsS.value;
  settingsS.value = { ...s, ui: { ...s.ui, lastChangeAt: nowISO() } };
  clearTimeout(settingsTimer);
  settingsTimer = window.setTimeout(() => db.settings.put(settingsS.value), 400);
}

export async function updateSettings(patch: Partial<Settings> | ((s: Settings) => Settings)) {
  const next = typeof patch === 'function' ? patch(settingsS.value) : { ...settingsS.value, ...patch };
  settingsS.value = next;
  await db.settings.put(next);
}
export async function updateUi(patch: Partial<Settings['ui']>) {
  await updateSettings((s) => ({ ...s, ui: { ...s.ui, ...patch } }));
}

export async function putHotel(h: Hotel) {
  const x = { ...h, updatedAt: nowISO() };
  await db.hotels.put(x);
  hotelsS.value = { ...hotelsS.value, [x.id]: x };
  markChanged();
  return x;
}
export async function putTrip(t: Trip) {
  const x = { ...t, updatedAt: nowISO() };
  await db.trips.put(x);
  tripsS.value = { ...tripsS.value, [x.id]: x };
  markChanged();
  return x;
}
export async function putStay(s: Stay) {
  const x = { ...s, updatedAt: nowISO() };
  await db.stays.put(x);
  staysS.value = { ...staysS.value, [x.id]: x };
  markChanged();
  return x;
}
export async function putStays(list: Stay[]) {
  if (!list.length) return;
  const now = nowISO();
  const xs = list.map((s) => ({ ...s, updatedAt: now }));
  await db.stays.bulkPut(xs);
  const m = { ...staysS.value };
  for (const x of xs) m[x.id] = x;
  staysS.value = m;
  markChanged();
}
export async function patchStay(id: ID, fn: (s: Stay) => Stay) {
  const s = staysS.value[id];
  if (!s) return;
  return putStay(fn(s));
}
export async function putNote(n: Note) {
  const x = { ...n, updatedAt: nowISO() };
  await db.notes.put(x);
  notesS.value = { ...notesS.value, [x.id]: x };
  markChanged();
  return x;
}
export async function deleteNote(id: ID) {
  await db.notes.delete(id);
  const m = { ...notesS.value };
  delete m[id];
  notesS.value = m;
  markChanged();
}

// ---------------- factories ----------------
export function newHotel(p: Partial<Hotel>): Hotel {
  const now = nowISO();
  return {
    id: uid('h'), nameZh: '', nameEn: '', aliases: [], group: 'other', brand: '', cityId: '', cityName: '', state: '',
    stateCode: '', country: '', countryName: '', region: 'other', lat: null, lng: null, createdAt: now, updatedAt: now, ...p,
  };
}
export function newStay(p: Partial<Stay> & { hotelId: ID; checkIn: string; checkOut: string }, group: Group, currency = 'USD' as any): Stay {
  const now = nowISO();
  return {
    id: uid('s'), tripId: null, approx: false, approxNights: null, entry: 'live', cancelled: false, checkedOut: false,
    sample: false, finalRoom: '', rating: null, coverPhotoId: null, createdAt: now, updatedAt: now, checklist: {},
    customChecklist: [], quickUpgrade: null, review: emptyReview(settingsS.value, group, currency), xhs: emptyXhs(), flowDone: false,
    ...p,
  };
}
export function newTrip(p: Partial<Trip>): Trip {
  const now = nowISO();
  return { id: uid('t'), name: '', color: 'blue', coverPhotoId: null, desc: '', companions: [], createdAt: now, updatedAt: now, ...p };
}

// ---------------- selectors ----------------
export function notesOf(stayId: ID): Note[] {
  return Object.values(notesS.value).filter((n) => n.stayId === stayId).sort((a, b) => (a.at < b.at ? -1 : 1));
}
export function photosOf(stayId: ID): PhotoMeta[] {
  return Object.values(photosS.value).filter((p) => p.stayId === stayId).sort((a, b) => a.order - b.order);
}
/** cover photo id for display: explicit cover → first photo → null */
export function displayCover(stay: Stay): ID | null {
  if (stay.coverPhotoId && photosS.value[stay.coverPhotoId]) return stay.coverPhotoId;
  return photosOf(stay.id)[0]?.id ?? null;
}
export function tripCover(tripId: ID): ID | null {
  const t = tripsS.value[tripId];
  if (t?.coverPhotoId && photosS.value[t.coverPhotoId]) return t.coverPhotoId;
  const list = D.value.trips[tripId]?.stays ?? [];
  for (const s of list) {
    const c = displayCover(s);
    if (c) return c;
  }
  return null;
}
export function tripPhotos(tripId: ID, max = 3): ID[] {
  const out: ID[] = [];
  const t = tripsS.value[tripId];
  const cover = tripCover(tripId);
  if (cover) out.push(cover);
  for (const s of D.value.trips[tripId]?.stays ?? []) {
    const c = displayCover(s);
    if (c && !out.includes(c)) out.push(c);
    if (out.length >= max) break;
  }
  if (out.length < max) {
    for (const s of D.value.trips[tripId]?.stays ?? []) {
      for (const p of photosOf(s.id)) {
        if (!out.includes(p.id)) out.push(p.id);
        if (out.length >= max) break;
      }
      if (out.length >= max) break;
    }
  }
  void t;
  return out.slice(0, max);
}
/** hotels that have at least one non-sample stay (used for 「以前住过」 matching) */
export function realHotels(): Hotel[] {
  const ids = new Set(Object.values(staysS.value).filter((s) => !s.sample).map((s) => s.hotelId));
  return Object.values(hotelsS.value).filter((h) => ids.has(h.id));
}

// ---------------- upgrade sync (§4.11) ----------------
export function withQuick(s: Stay, q: QuickUpgrade): Stay {
  let result: UpgradeResult = s.review.result;
  if (q === 'none') result = 'none';
  else if (q === 'minor') result = 'minor';
  else if (q === 'upgraded') result = ['higher', 'suite', 'premiumSuite'].includes(result as string) ? result : 'pending';
  else result = null;
  return { ...s, quickUpgrade: q, review: { ...s.review, result } };
}
export function withResult(s: Stay, r: UpgradeResult): Stay {
  let q: QuickUpgrade = null;
  if (r === 'none' || r === 'downgrade') q = 'none';
  else if (r === 'minor') q = 'minor';
  else if (r) q = 'upgraded';
  return { ...s, quickUpgrade: q, review: { ...s.review, result: r } };
}

// ---------------- photos ----------------
export async function addPhoto(stayId: ID, data: { full: Blob; thumb: Blob; w: number; h: number }) {
  const list = photosOf(stayId);
  const now = nowISO();
  const meta: PhotoMeta = {
    id: uid('p'), stayId, w: data.w, h: data.h, order: (list[list.length - 1]?.order ?? -1) + 1, isCover: false, createdAt: now, updatedAt: now,
  };
  await db.transaction('rw', db.photos, db.photoData, async () => {
    await db.photoData.put({ id: meta.id, full: data.full, thumb: data.thumb });
    await db.photos.put(meta);
  });
  photosS.value = { ...photosS.value, [meta.id]: meta };
  markChanged();
  return meta;
}
export async function deletePhoto(id: ID) {
  const p = photosS.value[id];
  if (!p) return;
  await db.transaction('rw', db.photos, db.photoData, async () => {
    await db.photos.delete(id);
    await db.photoData.delete(id);
  });
  const m = { ...photosS.value };
  delete m[id];
  photosS.value = m;
  const s = staysS.value[p.stayId];
  if (s?.coverPhotoId === id) await putStay({ ...s, coverPhotoId: null });
  for (const t of Object.values(tripsS.value)) if (t.coverPhotoId === id) await putTrip({ ...t, coverPhotoId: null });
  markChanged();
}
export async function setCover(stayId: ID, photoId: ID | null) {
  const s = staysS.value[stayId];
  if (!s) return;
  const list = photosOf(stayId).map((p) => ({ ...p, isCover: p.id === photoId, updatedAt: nowISO() }));
  await db.photos.bulkPut(list);
  const m = { ...photosS.value };
  for (const p of list) m[p.id] = p;
  photosS.value = m;
  await putStay({ ...s, coverPhotoId: photoId });
}
export async function movePhoto(stayId: ID, photoId: ID, dir: -1 | 1) {
  const list = photosOf(stayId);
  const i = list.findIndex((p) => p.id === photoId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  const now = nowISO();
  const upd = list.map((p, k) => ({ ...p, order: k, updatedAt: now }));
  await db.photos.bulkPut(upd);
  const m = { ...photosS.value };
  for (const p of upd) m[p.id] = p;
  photosS.value = m;
  markChanged();
}
export async function getPhotoData(id: ID): Promise<PhotoData | undefined> {
  return db.photoData.get(id);
}

// ---------------- delete with undo ----------------
export interface Snapshot {
  stays: Stay[];
  notes: Note[];
  photos: PhotoMeta[];
  photoData: PhotoData[];
  hotels: Hotel[];
  trips: Trip[];
}

async function removeStays(ids: ID[]): Promise<Snapshot> {
  const stays = ids.map((id) => staysS.value[id]).filter(Boolean);
  const notes = Object.values(notesS.value).filter((n) => ids.includes(n.stayId));
  const photos = Object.values(photosS.value).filter((p) => ids.includes(p.stayId));
  const photoData = (await db.photoData.bulkGet(photos.map((p) => p.id))).filter(Boolean) as PhotoData[];
  const remainingByHotel = new Set(Object.values(staysS.value).filter((s) => !ids.includes(s.id)).map((s) => s.hotelId));
  const hotels = Array.from(new Set(stays.map((s) => s.hotelId)))
    .filter((hid) => !remainingByHotel.has(hid))
    .map((hid) => hotelsS.value[hid])
    .filter(Boolean);
  await db.transaction('rw', [db.stays, db.notes, db.photos, db.photoData, db.hotels], async () => {
    await db.stays.bulkDelete(ids);
    await db.notes.bulkDelete(notes.map((n) => n.id));
    await db.photos.bulkDelete(photos.map((p) => p.id));
    await db.photoData.bulkDelete(photos.map((p) => p.id));
    await db.hotels.bulkDelete(hotels.map((h) => h.id));
  });
  batch(() => {
    const s = { ...staysS.value }; ids.forEach((id) => delete s[id]); staysS.value = s;
    const n = { ...notesS.value }; notes.forEach((x) => delete n[x.id]); notesS.value = n;
    const p = { ...photosS.value }; photos.forEach((x) => delete p[x.id]); photosS.value = p;
    const h = { ...hotelsS.value }; hotels.forEach((x) => delete h[x.id]); hotelsS.value = h;
  });
  markChanged();
  return { stays, notes, photos, photoData, hotels, trips: [] };
}

export async function deleteStay(id: ID): Promise<Snapshot> {
  return removeStays([id]);
}

export async function deleteTrip(id: ID): Promise<Snapshot> {
  const t = tripsS.value[id];
  const affected = Object.values(staysS.value).filter((s) => s.tripId === id);
  const now = nowISO();
  const upd = affected.map((s) => ({ ...s, tripId: null, updatedAt: now }));
  await db.transaction('rw', db.trips, db.stays, async () => {
    await db.trips.delete(id);
    await db.stays.bulkPut(upd);
  });
  batch(() => {
    const tr = { ...tripsS.value }; delete tr[id]; tripsS.value = tr;
    const m = { ...staysS.value }; upd.forEach((s) => (m[s.id] = s)); staysS.value = m;
  });
  markChanged();
  return { stays: affected, notes: [], photos: [], photoData: [], hotels: [], trips: t ? [t] : [] };
}

export async function restore(snap: Snapshot) {
  await db.transaction('rw', [db.stays, db.notes, db.photos, db.photoData, db.hotels, db.trips], async () => {
    await db.hotels.bulkPut(snap.hotels);
    await db.trips.bulkPut(snap.trips);
    await db.stays.bulkPut(snap.stays);
    await db.notes.bulkPut(snap.notes);
    await db.photoData.bulkPut(snap.photoData);
    await db.photos.bulkPut(snap.photos);
  });
  batch(() => {
    hotelsS.value = { ...hotelsS.value, ...toMap(snap.hotels) };
    tripsS.value = { ...tripsS.value, ...toMap(snap.trips) };
    staysS.value = { ...staysS.value, ...toMap(snap.stays) };
    notesS.value = { ...notesS.value, ...toMap(snap.notes) };
    photosS.value = { ...photosS.value, ...toMap(snap.photos) };
  });
  markChanged();
}

// ---------------- numbering lock (§4.4) ----------------
/** Lock numbers 1…n: every hotel whose current number ≤ n keeps it forever. */
export async function lockThrough(n: number) {
  const d = D.value;
  const upd: Stay[] = [];
  for (const [hid, num] of Object.entries(d.hotelNumber)) {
    if (num > n || d.lockedHotels.has(hid)) continue;
    const s = staysS.value[d.newStayOf[hid]];
    if (s) upd.push({ ...s, xhs: { ...s.xhs, locked: true, lockedNumber: num } });
  }
  await putStays(upd);
}

export async function setXhsStatus(stayId: ID, status: Stay['xhs']['status'], publishedDate?: string) {
  const s = staysS.value[stayId];
  if (!s) return;
  await putStay({ ...s, xhs: { ...s.xhs, status, publishedDate: status === 'published' ? publishedDate ?? s.xhs.publishedDate ?? localToday() : s.xhs.publishedDate } });
  if (status === 'published') {
    const k = D.value.kind[stayId];
    if (k?.k === 'new') await lockThrough(k.n);
  }
}

// ---------------- hotels merge (§4.6) ----------------
export async function mergeHotels(primaryId: ID, otherId: ID) {
  const a = hotelsS.value[primaryId], b = hotelsS.value[otherId];
  if (!a || !b || a.id === b.id) return;
  const aliasSet = new Set([...a.aliases, ...b.aliases, b.nameZh, b.nameEn].filter((x) => x && x !== a.nameZh && x !== a.nameEn));
  const merged: Hotel = {
    ...a,
    nameZh: a.nameZh || b.nameZh,
    nameEn: a.nameEn || b.nameEn,
    aliases: Array.from(aliasSet),
    brand: a.brand || b.brand,
    lat: a.lat ?? b.lat,
    lng: a.lng ?? b.lng,
  };
  const moved = Object.values(staysS.value).filter((s) => s.hotelId === otherId).map((s) => ({ ...s, hotelId: primaryId }));
  await db.transaction('rw', db.hotels, db.stays, async () => {
    await db.hotels.put({ ...merged, updatedAt: nowISO() });
    await db.hotels.delete(otherId);
    await db.stays.bulkPut(moved.map((s) => ({ ...s, updatedAt: nowISO() })));
  });
  batch(() => {
    const h = { ...hotelsS.value, [primaryId]: merged }; delete h[otherId]; hotelsS.value = h;
    const s = { ...staysS.value }; moved.forEach((x) => (s[x.id] = x)); staysS.value = s;
  });
  markChanged();
}

// ---------------- money ----------------
export async function recalcAllFx() {
  const fx = settingsS.value.fx;
  const now = nowISO();
  const upd = Object.values(staysS.value).map((s) => ({ ...s, review: { ...s.review, fx: structuredClone(fx), fxAt: now } }));
  await putStays(upd);
}

// ---------------- bulk / maintenance ----------------
export async function deleteSampleData() {
  const ids = Object.values(staysS.value).filter((s) => s.sample).map((s) => s.id);
  await removeStays(ids);
}

export async function clearAll() {
  await db.transaction('rw', [db.hotels, db.trips, db.stays, db.notes, db.photos, db.photoData, db.settings], async () => {
    await Promise.all([db.hotels.clear(), db.trips.clear(), db.stays.clear(), db.notes.clear(), db.photos.clear(), db.photoData.clear()]);
    const s = defaultSettings();
    s.ui = { ...s.ui, onboarded: true, onboardedAt: nowISO(), sampleSeeded: true, notePrivacyShown: settingsS.value.ui.notePrivacyShown };
    s.accountName = settingsS.value.accountName;
    await db.settings.put(s);
  });
  await loadAll();
}

export function hasRealData(): boolean {
  return Object.values(staysS.value).some((s) => !s.sample);
}
