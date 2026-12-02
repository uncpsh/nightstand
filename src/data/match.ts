// §4.6 酒店去重：模糊匹配中文名、英文名、别名；另外用「品牌 + 城市」做跨语言匹配（Park Hyatt Tokyo ↔ 东京柏悦）。
import { BRANDS, type Brand } from './brands';
import { cityKey } from './logic';
import { detectAlias, detectCity, searchCities, type City } from './geo';
import type { Hotel } from './types';
import { norm, similarity } from '../lib/util';

const brandKw: { b: Brand; k: string }[] = [];
for (const b of BRANDS) {
  for (const raw of [b.zh, b.en, ...(b.kw || [])]) {
    const k = norm(raw);
    const cjk = /[㐀-鿿]/.test(k);
    if ((cjk && k.length >= 2) || (!cjk && k.length >= 3)) brandKw.push({ b, k });
  }
}

export function detectBrand(text: string): Brand | null {
  const n = norm(text);
  let best: Brand | null = null;
  let len = 0;
  for (const { b, k } of brandKw) {
    if (k.length > len && n.includes(k)) { best = b; len = k.length; }
  }
  return best;
}

export interface HotelMatch { hotel: Hotel; score: number }

function cityMatches(h: Hotel, c: City): boolean {
  if (h.cityId && h.cityId === c.id) return true;
  const hn = norm(h.cityName);
  return !!hn && (hn === c.nzh || hn === c.nen);
}

export function matchHotels(q: string, hotels: Hotel[]): HotelMatch[] {
  const n = norm(q);
  if (n.length < 2) return [];
  const brand = detectBrand(q);
  const city = detectCity(q);
  const out: HotelMatch[] = [];
  for (const h of hotels) {
    const names = [h.nameZh, h.nameEn, ...h.aliases].map(norm).filter(Boolean);
    let score = 0;
    for (const nm of names) {
      if (nm === n) score = Math.max(score, 1);
      else if (nm.includes(n) || (n.includes(nm) && nm.length >= 3)) score = Math.max(score, 0.9);
      else score = Math.max(score, similarity(nm, n) * 0.9);
    }
    if (brand && city && h.brand === brand.id && cityMatches(h, city)) score = Math.max(score, 0.85);
    if (score >= 0.5) out.push({ hotel: h, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}

/** 新建酒店时：同一座城市里名字相近（或同品牌）的酒店 →「是同一家吗？」 */
export function similarInCity(name: string, brandId: string, city: { cityId: string; country: string; cityName: string }, hotels: Hotel[]): Hotel[] {
  const key = city.cityId || `${city.country}:${city.cityName}`;
  return hotels.filter((h) => {
    if (cityKey(h) !== key) return false;
    if (brandId && h.brand === brandId) return true;
    return [h.nameZh, h.nameEn, ...h.aliases].some((x) => x && similarity(x, name) >= 0.5);
  });
}

export function hotelDisplayName(h: Hotel): string {
  return h.nameZh || h.nameEn || '未命名酒店';
}
export function hotelSubName(h: Hotel): string {
  return h.nameZh && h.nameEn ? h.nameEn : '';
}

// ---------------- suggestions: city + brand → a likely hotel name ----------------
// 「首尔君」→ 首尔 + 君悦 →「首尔君悦酒店 · Grand Hyatt Seoul」. Nothing is looked up online: the name is composed
// from the built-in city and brand tables, so a newly opened hotel works as long as it follows the usual naming.
export interface HotelSuggestion { zh: string; en: string; brand: Brand; city: City; via?: string }

const NO_COMPOSE = /collection|autograph|tribute|design hotels|mgallery|emblems|jdv|destination by|caption by|unbound|grand vacations|executive apartments/i;
const MAIN_GROUPS = ['hyatt', 'hilton'];
const cjk = (s: string) => /[㐀-鿿]/.test(s);

function composeZh(b: Brand, c: City): string {
  if (!cjk(b.zh)) return '';
  const name = c.zh + b.zh;
  return /(酒店|宾馆|度假村|公寓)$/.test(b.zh) ? name : name + '酒店';
}
function composeEn(b: Brand, c: City): string {
  const en = b.en.replace(/\s+(Hotels & Resorts|Hotels and Resorts|Hotels|Resorts)$/i, '');
  return `${en} ${c.en}`;
}

/** brands whose name starts with (or, for longer input, contains) the fragment */
function brandsByFragment(frag: string): Brand[] {
  if (!frag) return [];
  const isCjk = cjk(frag);
  return BRANDS.filter((b) => !NO_COMPOSE.test(b.en)).filter((b) => {
    const keys = [b.zh, b.en, ...(b.kw || [])].map(norm);
    return keys.some((k) => k.startsWith(frag) || (frag.length >= (isCjk ? 2 : 4) && k.includes(frag)));
  });
}

export function suggestHotels(q: string, limit = 5): HotelSuggestion[] {
  const n = norm(q);
  if (n.length < 2) return [];
  const out: HotelSuggestion[] = [];
  const push = (b: Brand, c: City, via?: string) => {
    if (out.some((x) => x.brand.id === b.id && x.city.id === c.id)) return;
    out.push({ zh: composeZh(b, c), en: composeEn(b, c), brand: b, city: c, via });
  };
  // 1. a full city (or district alias) in the text; the rest is the start of a brand
  const alias = detectAlias(q);
  const city = detectCity(q);
  const hits: { c: City; key: string; via?: string }[] = [];
  if (alias && (!city || alias.n.length >= Math.max(city.nzh.length, 2))) hits.push({ c: alias.c, key: alias.n, via: alias.label });
  if (city) hits.push({ c: city, key: n.includes(city.nzh) ? city.nzh : city.nen });
  for (const { c, key, via } of hits) {
    const rest = n.replace(key, '').replace(/酒店$/, '');
    const full = detectBrand(rest);
    const brands = full ? [full] : brandsByFragment(rest);
    for (const b of rank(brands)) push(b, c, via);
  }
  // 2. a full brand in the text; the rest is the start of a city (「Grand Hyatt Se」)
  if (!out.length) {
    const b = detectBrand(q);
    if (b && !NO_COMPOSE.test(b.en)) {
      const keys = [b.zh, b.en, ...(b.kw || [])].map(norm).filter((k) => n.includes(k)).sort((x, y) => y.length - x.length);
      const rest = keys.length ? n.replace(keys[0], '') : '';
      if (rest.length >= (cjk(rest) ? 1 : 2)) {
        // no population data: shorter names (Seoul, Tokyo, Paris) are far more often the big city than Seward or Sedona
        searchCities(rest, 5000).sort((x, y) => x.en.length - y.en.length).slice(0, 3).forEach((c) => push(b, c));
      }
    }
  }
  return out.slice(0, limit);
}

function rank(list: Brand[]): Brand[] {
  return list.slice().sort((a, b) => (MAIN_GROUPS.includes(a.group) ? 0 : 1) - (MAIN_GROUPS.includes(b.group) ? 0 : 1));
}
