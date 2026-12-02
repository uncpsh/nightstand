// §4.6 酒店去重：模糊匹配中文名、英文名、别名；另外用「品牌 + 城市」做跨语言匹配（Park Hyatt Tokyo ↔ 东京柏悦）。
import { BRANDS, type Brand } from './brands';
import { cityKey } from './logic';
import { detectCity, type City } from './geo';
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
