// Shared inputs for the entry flows: hotel name (with 4.6 matching), city (built-in table or map pick), group/brand.
import { useEffect, useState } from 'preact/hooks';
import { BRANDS, brandById, brandsOf } from '../data/brands';
import { GROUPS, groupLabel, regionOfCountry } from '../data/constants';
import { countryZh, detectCity, loadCities, locate, searchAliases, searchCities, searchCountryCities, type City, type Located } from '../data/geo';
import { detectBrand, matchHotels, hotelDisplayName, suggestHotels } from '../data/match';
import { realHotels } from '../data/store';
import type { Group, Hotel, Region } from '../data/types';
import { hasCJK, norm, uid } from '../lib/util';
import { Icon } from '../ui/icons';
import { MapView } from '../ui/MapView';
import { openSheet, SheetHead, TextInput } from '../ui/components';

export interface CityVal {
  cityId: string; cityName: string; state: string; stateCode: string; country: string; countryName: string; region: Region;
  lat: number | null; lng: number | null;
}
export function cityValOf(c: City): CityVal {
  return {
    cityId: c.id, cityName: c.zh, state: c.admin1Zh, stateCode: c.admin1, country: c.iso2, countryName: countryZh(c.iso2),
    region: regionOfCountry(c.iso2), lat: c.lat, lng: c.lng,
  };
}
export function cityValOfHotel(h: Hotel): CityVal {
  return { cityId: h.cityId, cityName: h.cityName, state: h.state, stateCode: h.stateCode, country: h.country, countryName: h.countryName, region: h.region, lat: h.lat, lng: h.lng };
}

export interface HotelDraft {
  hotelId: string | null;
  name: string;
  altName: string;
  group: Group;
  brand: string;
  touched: boolean; // group/brand picked by hand
  cityGuess: CityVal | null;
}
export const emptyHotelDraft = (): HotelDraft => ({ hotelId: null, name: '', altName: '', group: 'other', brand: '', touched: false, cityGuess: null });

export function draftNames(d: HotelDraft): { nameZh: string; nameEn: string } {
  const a = d.name.trim(), b = d.altName.trim();
  if (hasCJK(a)) return { nameZh: a, nameEn: b };
  return { nameZh: b, nameEn: a };
}

/** 酒店名输入：边输入边匹配「以前住过」，并自动识别集团、品牌和城市 */
export function HotelNameInput({ value, onChange, onPickExisting, autoFocus }: {
  value: HotelDraft; onChange: (d: HotelDraft) => void; onPickExisting: (h: Hotel) => void; autoFocus?: boolean;
}) {
  const [, force] = useState(0);
  useEffect(() => { loadCities().then(() => force((x) => x + 1)); }, []);
  const matches = value.hotelId ? [] : matchHotels(value.name, realHotels());
  // composed from city + brand, updated on every keystroke; hide once one is picked (name equals a suggestion)
  const sugg = value.hotelId ? [] : suggestHotels(value.name).filter((s) =>
    !matches.some((m) => m.hotel.brand === s.brand.id && m.hotel.cityId === s.city.id) && norm(value.name) !== norm(s.zh || s.en));
  const setName = (name: string) => {
    const next: HotelDraft = { ...value, name, hotelId: null };
    if (!value.touched) {
      const b = detectBrand(name);
      next.brand = b?.id ?? '';
      next.group = b?.group ?? 'other';
    }
    const c = detectCity(name);
    next.cityGuess = c ? cityValOf(c) : null;
    onChange(next);
  };
  const cjk = hasCJK(value.name);
  return (
    <div class="col gap-12">
      <TextInput class="big" value={value.name} onInput={setName} placeholder="酒店名，中英文都可以" autoFocus={autoFocus} />
      {matches.length > 0 && (
        <div class="col">
          {matches.map((m) => (
            <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => onPickExisting(m.hotel)}>
              <Icon name="clock" size={20} />
              <div class="flex1">
                <div class="t-cap">以前住过</div>
                <div style={{ fontWeight: 600 }}>
                  {hotelDisplayName(m.hotel)}{m.hotel.nameZh && m.hotel.nameEn ? `（${m.hotel.nameEn}）` : ''} · {m.hotel.cityName}
                </div>
              </div>
              <span class="chip sm on static">选用</span>
            </button>
          ))}
        </div>
      )}
      {sugg.length > 0 && (
        <div class="col">
          {sugg.map((s) => (
            <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => onChange({
              ...value, name: s.zh || s.en, altName: s.zh ? s.en : '', group: s.brand.group, brand: s.brand.id, touched: true, cityGuess: cityValOf(s.city),
            })}>
              <Icon name="search" size={20} />
              <div class="flex1">
                <div style={{ fontWeight: 600 }}>{s.zh || s.en}</div>
                <div class="t-cap">{[s.zh ? s.en : '', [s.city.zh, countryZh(s.city.iso2)].join('，') + (s.via ? `（${s.via}）` : '')].filter(Boolean).join(' · ')}</div>
              </div>
              <span class="chip sm static">选用</span>
            </button>
          ))}
          <div class="t-cap" style={{ padding: '6px 0 0' }}>按城市和品牌拼出来的名字，不对可以接着改</div>
        </div>
      )}
      {value.name.trim().length > 0 && (
        <>
          <TextInput value={value.altName} onInput={(v) => onChange({ ...value, altName: v })} placeholder={cjk ? '英文名（可选）' : '中文名（可选）'} />
          <button class="row press" style={{ minHeight: 44, gap: 8, textAlign: 'left' }} onClick={async () => {
            const r = await pickGroupBrand(value.group, value.brand);
            if (r) onChange({ ...value, group: r.group, brand: r.brand, touched: true });
          }}>
            <span class="chip sm static">{groupLabel(value.group)}</span>
            <span class="chip sm static">{value.brand ? brandById(value.brand)?.zh ?? value.brand : '品牌未识别'}</span>
            <span class="t-cap">点这里修改集团和品牌</span>
          </button>
        </>
      )}
    </div>
  );
}

export function pickGroupBrand(group: Group, brand: string): Promise<{ group: Group; brand: string } | undefined> {
  return openSheet((close) => <GroupBrandSheet group={group} brand={brand} close={close} />);
}
function GroupBrandSheet({ group: g0, brand: b0, close }: { group: Group; brand: string; close: (v?: any) => void }) {
  const [g, setG] = useState<Group>(g0);
  const [b, setB] = useState(b0);
  const [custom, setCustom] = useState(b0 && !brandById(b0) ? b0 : '');
  const list = brandsOf(g);
  return (
    <>
      <SheetHead title="集团和品牌" onClose={() => close()} />
      <div class="sheet-body col gap-16">
        <div class="opts">
          {GROUPS.map((x) => (
            <button class={'chip' + (g === x.id ? ' on' : '')} onClick={() => { setG(x.id); if (brandById(b)?.group !== x.id) setB(''); }}>{x.label}</button>
          ))}
        </div>
        {list.length > 0 && (
          <div class="opts">
            {list.map((x) => (
              <button class={'chip sm' + (b === x.id ? ' on' : '')} onClick={() => { setB(b === x.id ? '' : x.id); setCustom(''); }}>{x.zh}</button>
            ))}
          </div>
        )}
        <TextInput value={custom} onInput={(v) => { setCustom(v); setB(v); }} placeholder="其他品牌（手填）" />
      </div>
      <div class="sheet-foot"><button class="btn block" onClick={() => close({ group: g, brand: b })}>确定</button></div>
    </>
  );
}

/** 城市：从内置城市表里搜（中英文），找不到可以在地图上点选 */
export function CityInput({ value, onChange, autoFocus }: { value: CityVal | null; onChange: (c: CityVal | null) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => { loadCities().then(() => setReady(true)); }, []);
  const aliasHits = ready && q ? searchAliases(q) : [];
  const countryHits = ready && q ? searchCountryCities(q) : [];
  const results = ready && q
    ? [...aliasHits.map((a) => ({ c: a.c, via: a.label })), ...countryHits.map((c) => ({ c, via: '' })), ...searchCities(q, 12).map((c) => ({ c, via: '' }))]
        .filter((x, i, arr) => arr.findIndex((y) => y.c.id === x.c.id) === i).slice(0, 12)
    : [];
  return (
    <div class="col gap-12">
      {value && (
        <div class="row" style={{ padding: '14px 16px', borderRadius: 16, background: 'var(--btn-bg)', color: 'var(--btn-fg)' }}>
          <Icon name="pin" size={20} />
          <div class="flex1">
            <div style={{ fontWeight: 600 }}>{value.cityName}</div>
            <div style={{ fontSize: 13, opacity: 0.7 }}>{[value.state, value.countryName].filter(Boolean).join(' · ')}</div>
          </div>
          <button class="link-btn" style={{ color: 'inherit' }} onClick={() => onChange(null)}>更换</button>
        </div>
      )}
      {!value && (
        <>
          <div class="search">
            <Icon name="search" size={20} style={{ color: 'var(--text2)' }} />
            <input value={q} placeholder="搜城市，中英文都可以" onInput={(e) => setQ((e.target as HTMLInputElement).value)} autoFocus={autoFocus} />
          </div>
          <div class="col">
            {results.map(({ c, via }) => (
              <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => { onChange(cityValOf(c)); setQ(''); }}>
                <div class="flex1">
                  <div style={{ fontWeight: 600 }}>{c.zh} <span class="t-cap">{c.en}{via ? ` · ${via}在这里` : ''}</span></div>
                  <div class="t-cap">{[c.admin1Zh, countryZh(c.iso2)].filter(Boolean).join(' · ')}</div>
                </div>
              </button>
            ))}
            {q && ready && !results.length && <div class="t-cap" style={{ padding: '8px 0' }}>内置城市表里没找到「{q}」</div>}
          </div>
          <button class="btn secondary" onClick={async () => { const v = await mapPick(q); if (v) onChange(v); }}>
            <Icon name="crosshair" size={20} />找不到？在地图上点选
          </button>
        </>
      )}
    </div>
  );
}

export function mapPick(initialName = ''): Promise<CityVal | undefined> {
  return openSheet((close) => <MapPick close={close} initialName={initialName} />, { full: true });
}
function MapPick({ close, initialName }: { close: (v?: CityVal) => void; initialName: string }) {
  const [pt, setPt] = useState<[number, number] | null>(null);
  const [loc, setLoc] = useState<Located | null | 'loading'>(null);
  const [name, setName] = useState(initialName);
  return (
    <>
      <SheetHead title="在地图上点选位置" onClose={() => close()} />
      <div class="sheet-body col gap-16" style={{ padding: 0 }}>
        <div style={{ borderRadius: 24, overflow: 'hidden', margin: '0 20px' }}>
          <MapView visited={new Set()} dots={[]} height={340} pin={pt} autoFitKey=""
            onPick={(lng, lat) => {
              setPt([lng, lat]);
              setLoc('loading');
              locate(lng, lat).then(setLoc);
            }} />
        </div>
        <div class="px col gap-12">
          <div class="t-cap">双指放大后点一下酒店所在的位置，州或省会按位置自动判断</div>
          <div style={{ fontWeight: 600 }}>
            {loc === 'loading' ? '识别中…' : loc ? [loc.countryName, loc.state].filter(Boolean).join(' · ') : pt ? '这里好像是海上，请点在陆地上' : '还没选位置'}
          </div>
          <TextInput value={name} onInput={setName} placeholder="城市名" />
        </div>
      </div>
      <div class="sheet-foot">
        <button class="btn block" disabled={!pt || !loc || loc === 'loading' || !name.trim()}
          onClick={() => {
            if (!pt || !loc || loc === 'loading') return;
            close({
              cityId: 'custom:' + uid(), cityName: name.trim(), state: loc.state, stateCode: loc.stateCode, country: loc.country,
              countryName: loc.countryName, region: loc.region, lat: Math.round(pt[1] * 1e4) / 1e4, lng: Math.round(pt[0] * 1e4) / 1e4,
            });
          }}>用这个位置</button>
      </div>
    </>
  );
}

export const ALL_BRANDS = BRANDS;
