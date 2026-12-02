// Offline map + city table (both bundled; loaded lazily so the first paint stays fast).
import { feature as topoFeature } from 'topojson-client';
import { geoContains } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { regionOfCountry } from './constants';
import type { Region } from './types';
import { norm } from '../lib/util';

export type MapFeature = Feature<Geometry, { id?: string; iso2?: string; zh: string; key: string; layer: 'countries' | 'us' | 'cn' }>;

export interface MapData {
  countries: MapFeature[];
  us: MapFeature[];
  cn: MapFeature[];
  regions: MapFeature[]; // countries + us + cn (draw order: countries, us, cn on top)
  cnline: Feature[];
  byKey: Map<string, MapFeature>;
}

let mapP: Promise<MapData> | null = null;
let mapData: MapData | null = null;
export function loadMap(): Promise<MapData> {
  if (!mapP) {
    mapP = import('./map.topo.json').then((mod: any) => {
      const topo = mod.default ?? mod;
      const get = (name: string, layer: 'countries' | 'us' | 'cn'): MapFeature[] => {
        const fc = topoFeature(topo, topo.objects[name]) as unknown as FeatureCollection;
        return fc.features.map((f: any) => {
          const p = f.properties || {};
          const key = layer === 'countries' ? p.iso2 : p.id;
          return { ...f, properties: { ...p, key, layer } } as MapFeature;
        }).filter((f) => f.properties.key);
      };
      const countries = get('countries', 'countries');
      const us = get('us', 'us');
      const cn = get('cn', 'cn');
      let cnline: Feature[] = [];
      if (topo.objects.cnline) {
        const l = topoFeature(topo, topo.objects.cnline) as any;
        cnline = l.type === 'FeatureCollection' ? l.features : [l];
      }
      const regions = [...countries, ...us, ...cn];
      const byKey = new Map<string, MapFeature>();
      for (const f of regions) byKey.set(f.properties.key, f);
      mapData = { countries, us, cn, regions, cnline, byKey };
      return mapData;
    });
  }
  return mapP;
}
/** the parsed map if it has already loaded (lets the map render without a skeleton flash) */
export const peekMap = () => mapData;

// ---------------- countries ----------------
export interface Country { iso2: string; num: string; zh: string; en: string }
let countryList: Country[] = [];
let countryP: Promise<Country[]> | null = null;
export function loadCountries(): Promise<Country[]> {
  if (!countryP) countryP = import('./countries.json').then((m: any) => (countryList = (m.default ?? m) as Country[]));
  return countryP;
}
export function countryZh(iso2: string): string {
  return countryList.find((c) => c.iso2 === iso2)?.zh ?? iso2;
}
export function allCountries(): Country[] {
  return countryList;
}

// ---------------- cities ----------------
export interface City {
  id: string; zh: string; en: string; iso2: string; admin1: string; admin1Zh: string; lat: number; lng: number;
  nzh: string; nen: string;
}
let cityList: City[] = [];
let cityP: Promise<City[]> | null = null;
export function loadCities(): Promise<City[]> {
  if (!cityP) {
    cityP = Promise.all([import('./cities.json'), loadCountries()]).then(([m]: any) => {
      const rows = (m.default ?? m) as [string, string, string, string, string, string, number, number][];
      cityList = rows.map(([id, zh, en, iso2, admin1, admin1Zh, lat, lng]) => ({
        id, zh, en, iso2, admin1, admin1Zh, lat, lng, nzh: norm(zh), nen: norm(en),
      }));
      return cityList;
    });
  }
  return cityP;
}
export const citiesLoaded = () => cityList;
export function cityById(id: string): City | undefined {
  return cityList.find((c) => c.id === id);
}

const PRIORITY: Record<string, number> = { US: 0, CN: 0, JP: 1, HK: 1, MO: 1, TW: 1, KR: 1 };
export function searchCities(q: string, limit = 20): City[] {
  const n = norm(q);
  if (!n) return [];
  const scored: { c: City; s: number }[] = [];
  for (const c of cityList) {
    let s = -1;
    if (c.nzh === n || c.nen === n) s = 0;
    else if (c.nzh.startsWith(n) || c.nen.startsWith(n)) s = 1;
    else if (c.nzh.includes(n) || (n.length >= 3 && c.nen.includes(n))) s = 2;
    else if (n.length >= 2 && norm(c.admin1Zh).startsWith(n)) s = 3;
    if (s >= 0) scored.push({ c, s: s * 10 + (PRIORITY[c.iso2] ?? 2) });
  }
  scored.sort((a, b) => a.s - b.s || a.c.zh.length - b.c.zh.length);
  return scored.slice(0, limit).map((x) => x.c);
}

/** Find a city name inside a free-text hotel name: 「Park Hyatt Tokyo」 → 东京 */
export function detectCity(text: string): City | null {
  const n = norm(text);
  if (n.length < 2) return null;
  let best: City | null = null;
  let bestLen = 0;
  for (const c of cityList) {
    for (const name of [c.nzh, c.nen]) {
      if (!name) continue;
      const ok = /[㐀-鿿]/.test(name) ? name.length >= 2 : name.length >= 4;
      if (!ok || name.length < bestLen) continue;
      if (n.includes(name)) {
        const better = name.length > bestLen || (best && (PRIORITY[c.iso2] ?? 2) < (PRIORITY[best.iso2] ?? 2));
        if (better) { best = c; bestLen = name.length; }
      }
    }
  }
  return best;
}

export interface Located { country: string; countryName: string; stateCode: string; state: string; region: Region }
/** Point-in-polygon: country, and US state / Chinese province where we have polygons */
export async function locate(lng: number, lat: number): Promise<Located | null> {
  const map = await loadMap();
  await loadCountries();
  const pt: [number, number] = [lng, lat];
  for (const f of map.cn) {
    if (geoContains(f as any, pt)) {
      const k = f.properties.key;
      if (k === 'HK' || k === 'MO' || k === 'TW') return { country: k, countryName: countryZh(k), stateCode: '', state: '', region: regionOfCountry(k) };
      return { country: 'CN', countryName: countryZh('CN'), stateCode: k, state: f.properties.zh, region: 'cn' };
    }
  }
  for (const f of map.us) {
    if (geoContains(f as any, pt)) return { country: 'US', countryName: countryZh('US'), stateCode: f.properties.key, state: f.properties.zh, region: 'us' };
  }
  for (const f of map.countries) {
    if (geoContains(f as any, pt)) {
      const k = f.properties.key;
      return { country: k, countryName: f.properties.zh || countryZh(k), stateCode: '', state: '', region: regionOfCountry(k) };
    }
  }
  return null;
}
