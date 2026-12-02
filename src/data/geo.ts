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
export function countryEn(iso2: string): string {
  return countryList.find((c) => c.iso2 === iso2)?.en ?? iso2;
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
      buildAliases();
      return cityList;
    });
  }
  return cityP;
}

// Districts and landmarks people type instead of the city: 新宿 → 东京, 明洞 → 首尔, 外滩 → 上海 …
const ALIAS_SRC: [string, string, string[]][] = [
  ['东京', 'JP', ['新宿', '银座', '涩谷', '六本木', '浅草', '品川', '台场', '虎之门', '丸之内', '池袋', '日本桥', '赤坂', 'shinjuku', 'ginza', 'shibuya', 'roppongi', 'toranomon', 'marunouchi']],
  ['大阪', 'JP', ['梅田', '难波', '心斋桥', 'umeda', 'namba']],
  ['京都', 'JP', ['祇园', '岚山', 'gion', 'arashiyama']],
  ['首尔', 'KR', ['明洞', '江南', '弘大', '汝矣岛', '梨泰院', '南山', '东大门', '蚕室', 'gangnam', 'myeongdong', 'itaewon', 'yeouido']],
  ['上海', 'CN', ['外滩', '陆家嘴', '浦东', '静安', '徐汇', '新天地', '前滩', '虹桥']],
  ['北京', 'CN', ['王府井', '三里屯', '国贸', '金融街', '东直门', '亮马桥']],
  ['香港', 'HK', ['中环', '尖沙咀', '铜锣湾', '湾仔', '金钟', '九龙', 'central', 'tsimshatsui', 'causewaybay', 'kowloon']],
  ['新加坡', 'SG', ['滨海湾', '乌节路', '圣淘沙', 'marinabay', 'orchard', 'sentosa']],
  ['曼谷', 'TH', ['素坤逸', '是隆', 'sukhumvit', 'silom']],
  ['纽约', 'US', ['曼哈顿', '时代广场', '中城', '布鲁克林', 'manhattan', 'timessquare', 'midtown', 'brooklyn']],
  ['伦敦', 'GB', ['梅菲尔', '肯辛顿', 'mayfair', 'kensington']],
  ['巴黎', 'FR', ['香榭丽舍', 'champselysees']],
  ['杭州', 'CN', ['西湖', '千岛湖', '钱江新城']],
  ['三亚', 'CN', ['亚龙湾', '海棠湾', '三亚湾']],
  ['成都', 'CN', ['都江堰', '太古里', '春熙路']],
];
let aliases: { n: string; label: string; c: City }[] = [];
function buildAliases() {
  aliases = [];
  for (const [zh, iso2, list] of ALIAS_SRC) {
    const c = cityList.find((x) => x.zh === zh && x.iso2 === iso2);
    if (c) for (const a of list) aliases.push({ n: norm(a), label: a, c });
  }
}
/** a district / landmark alias found inside the text */
export function detectAlias(text: string): { label: string; c: City; n: string } | null {
  const n = norm(text);
  let best: (typeof aliases)[number] | null = null;
  for (const a of aliases) if (a.n.length >= 2 && n.includes(a.n) && (!best || a.n.length > best.n.length)) best = a;
  return best;
}
/** alias matches for the city search box (prefix) */
export function searchAliases(q: string): { label: string; c: City }[] {
  const n = norm(q);
  if (!n) return [];
  return aliases.filter((a) => a.n.startsWith(n) || (n.length >= 2 && a.n.includes(n))).slice(0, 4);
}
/** typing a country (韩国 / Korea) lists its cities */
export function searchCountryCities(q: string, limit = 8): City[] {
  const n = norm(q);
  if (n.length < 2) return [];
  const iso = Array.from(new Set(cityList.map((c) => c.iso2))).find((i) => norm(countryZh(i)) === n || norm(countryEn(i)) === n);
  return iso ? cityList.filter((c) => c.iso2 === iso).slice(0, limit) : [];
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
