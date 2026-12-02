// §5.4 旅行详情 + §5.5 酒店页
import { useState } from 'preact/hooks';
import { D, hotelsS, mergeHotels, putHotel, putTrip, tripCover, tripPhotos, tripsS } from '../data/store';
import { brandById } from '../data/brands';
import { groupLabel } from '../data/constants';
import { hotelDisplayName, hotelSubName } from '../data/match';
import type { Hotel, ID } from '../data/types';
import { fmtRange } from '../lib/dates';
import { norm } from '../lib/util';
import { StayCard, StayRow } from '../ui/cards';
import { actionMenu, confirmDialog, Empty, openSheet, SheetHead, TextInput, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { Ph } from '../ui/photo';
import { back, nav } from '../ui/router';
import { ColorPick, editTripSheet } from './flows';
import { deleteTripWithUndo } from './Timeline';
import { CityInput, cityValOfHotel, pickGroupBrand, type CityVal } from './pickers';

export function TripDetail({ id }: { id: ID }) {
  const t = tripsS.value[id];
  const d = D.value;
  if (!t) return <div class="page no-nav"><div class="page-head"><button class="icon-btn light" onClick={() => back()}><Icon name="left" /></button></div><Empty title="这趟旅行不存在" /></div>;
  const info = d.trips[id];
  const cover = tripCover(id);
  const others = tripPhotos(id, 4).filter((p) => p !== cover).slice(0, 3);
  const menu = () =>
    actionMenu(null, [
      { label: '编辑', icon: 'edit', onSelect: () => editTripSheet(t) },
      { label: '换封套色', icon: 'circle', onSelect: () => openSheet((close) => (
        <>
          <SheetHead title="封套色" onClose={() => close()} />
          <div class="sheet-body"><ColorPick value={t.color} onChange={async (c) => { await putTrip({ ...t, color: c }); close(); }} /></div>
        </>
      )) },
      { label: '换封面', icon: 'image', onSelect: () => editTripSheet(t) },
      { label: '删除旅行', icon: 'trash', danger: true, onSelect: async () => {
        if (await confirmDialog({ title: '删除这趟旅行？', message: '下面的入住会保留下来，变成不属于任何旅行。', ok: '删除', danger: true })) {
          await deleteTripWithUndo(t);
          back('/timeline');
        }
      } },
    ]);
  return (
    <div class="page no-nav">
      <div style={{ position: 'relative' }}>
        <div style={{ display: 'grid', gridTemplateColumns: others.length ? '2fr 1fr' : '1fr', gap: 4, height: '52vh', minHeight: 300 }}>
          <Ph id={cover} size="full" text={cover ? '' : t.name} textCenter style={{ borderRadius: 0, height: '100%' }} />
          {others.length > 0 && (
            <div style={{ display: 'grid', gridTemplateRows: `repeat(${others.length}, 1fr)`, gap: 4 }}>
              {others.map((p) => <Ph id={p} style={{ borderRadius: 0 }} />)}
            </div>
          )}
        </div>
        <div class="row-between" style={{ position: 'absolute', left: 16, right: 16, top: 'calc(var(--sat) + 8px)' }}>
          <button class="icon-btn glass" onClick={() => back()} aria-label="返回"><Icon name="left" /></button>
          <button class="icon-btn glass" onClick={menu} aria-label="更多"><Icon name="more" /></button>
        </div>
        <div class="glass" style={{ position: 'absolute', left: 16, right: 16, bottom: 16, borderRadius: 24, padding: '14px 16px' }}>
          <div class="row" style={{ gap: 8 }}>
            <span class={'env env-' + t.color} style={{ width: 14, height: 14, padding: 0, borderRadius: 999, flex: '0 0 auto' }} />
            <div class="ellipsis" style={{ fontSize: 22, fontWeight: 600 }}>{t.name}</div>
          </div>
          <div style={{ fontSize: 13, opacity: 0.75 }}>{info?.start && info.end ? fmtRange(info.start, info.end) : '还没有入住'} · {info?.hotels ?? 0}家 {info?.nights ?? 0}晚</div>
        </div>
      </div>
      <div class="px mt-24 col gap-12">
        {t.desc && <div style={{ fontSize: 17 }}>{t.desc}</div>}
        {t.companions.length > 0 && (
          <div class="row" style={{ gap: 6, flexWrap: 'wrap' }}><Icon name="users" size={18} />{t.companions.map((c) => <span class="chip sm static">{c}</span>)}</div>
        )}
      </div>
      <div class="px">
        <div class="section-title"><h3>住过的酒店</h3><span class="t-cap">{info?.stays.length ?? 0} 条</span></div>
        {info?.stays.length ? <div class="col gap-24">{info.stays.map((s) => <StayCard stay={s} />)}</div> : <Empty title="还没有入住" sub="新建入住时选这趟旅行，或者在入住的编辑里改所属旅行" />}
      </div>
    </div>
  );
}

export function HotelPage({ id }: { id: ID }) {
  const h = hotelsS.value[id];
  const d = D.value;
  if (!h) return <div class="page no-nav"><div class="page-head"><button class="icon-btn light" onClick={() => back()}><Icon name="left" /></button></div><Empty title="这家酒店不存在" sub="可能已经合并或删除了" /></div>;
  const stays = (d.staysByHotel[id] ?? []).slice().reverse();
  const fp = stays.filter((s) => d.footprint.includes(s));
  const nights = fp.reduce((a, s) => a + (d.nights[s.id] || 0), 0);
  const n = d.hotelNumber[id];
  const brand = brandById(h.brand);
  return (
    <div class="page no-nav">
      <div class="page-head row-between">
        <button class="icon-btn light" onClick={() => back()} aria-label="返回"><Icon name="left" /></button>
        <button class="icon-btn light" aria-label="更多" onClick={() => actionMenu(null, [
          { label: '编辑名称、别名和城市', icon: 'edit', onSelect: () => editHotelSheet(h) },
          { label: '合并到另一家酒店', icon: 'merge', onSelect: () => mergeSheet(h) },
        ])}><Icon name="more" /></button>
      </div>
      <div class="px">
        <div class="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {n && <span class="tag">{d.lockedHotels.has(id) && <Icon name="lock" size={12} stroke={2} />}第{n}家</span>}
          {!n && d.predicted[id] && <span class="tag light">预计第{d.predicted[id]}家</span>}
          <span class="tag light">{groupLabel(h.group)}</span>
          {h.brand && <span class="tag light">{brand?.zh ?? h.brand}</span>}
        </div>
        <div class="t-large mt-16">{hotelDisplayName(h)}</div>
        {hotelSubName(h) && <div class="t-cap" style={{ fontSize: 15 }}>{hotelSubName(h)}</div>}
        {h.aliases.length > 0 && <div class="t-cap mt-8">别名：{h.aliases.join('、')}</div>}
        <div class="row mt-8" style={{ gap: 6 }}><Icon name="pin" size={18} /><span>{[h.cityName, h.state, h.countryName].filter(Boolean).join(' · ')}</span></div>
        {d.conflict.has(id) && <div class="t-cap mt-8">编号没有按日期排，因为前面的编号已经发布</div>}
        <div class="card card-pad mt-24 row">
          <div class="flex1"><div class="big-num">{fp.length}</div><div class="t-cap">住过几次</div></div>
          <div class="flex1"><div class="big-num">{nights}</div><div class="t-cap">一共几晚</div></div>
        </div>
        <div class="section-title"><h3>每次入住</h3></div>
        <div class="card" style={{ padding: '0 16px' }}>
          {stays.map((s) => <StayRow stay={s} showHotel={false} />)}
        </div>
        <div class="row mt-24" style={{ gap: 8 }}>
          <button class="btn secondary flex1" onClick={() => editHotelSheet(h)}><Icon name="edit" size={18} />编辑</button>
          <button class="btn secondary flex1" onClick={() => mergeSheet(h)}><Icon name="merge" size={18} />合并</button>
        </div>
      </div>
    </div>
  );
}

function editHotelSheet(h: Hotel) {
  openSheet((close) => <HotelEdit h={h} close={close} />, { full: true });
}
function HotelEdit({ h, close }: { h: Hotel; close: () => void }) {
  const [x, setX] = useState<Hotel>(h);
  const [aliases, setAliases] = useState(h.aliases.join('、'));
  const [city, setCity] = useState<CityVal | null>(cityValOfHotel(h));
  const save = async () => {
    const c = city ?? cityValOfHotel(h);
    await putHotel({
      ...x, aliases: aliases.split(/[、,，\n]+/).map((a) => a.trim()).filter(Boolean),
      cityId: c.cityId, cityName: c.cityName, state: c.state, stateCode: c.stateCode, country: c.country, countryName: c.countryName, region: c.region, lat: c.lat, lng: c.lng,
    });
    close();
    toast('已保存');
  };
  return (
    <>
      <SheetHead title="编辑酒店" onClose={close} />
      <div class="sheet-body col gap-24">
        <label class="field"><span class="field-label">中文名</span><TextInput value={x.nameZh} onInput={(v) => setX({ ...x, nameZh: v })} /></label>
        <label class="field"><span class="field-label">英文名</span><TextInput value={x.nameEn} onInput={(v) => setX({ ...x, nameEn: v })} /></label>
        <label class="field"><span class="field-label">别名（用顿号分开）</span><TextInput value={aliases} onInput={setAliases} placeholder="例如：PH Tokyo、新宿柏悦" /></label>
        <button class="row press" style={{ minHeight: 44, gap: 8 }} onClick={async () => { const r = await pickGroupBrand(x.group, x.brand); if (r) setX({ ...x, group: r.group, brand: r.brand }); }}>
          <span class="chip sm static">{groupLabel(x.group)}</span><span class="chip sm static">{brandById(x.brand)?.zh ?? (x.brand || '无品牌')}</span><span class="t-cap">修改集团和品牌</span>
        </button>
        <div class="field"><span class="field-label">所在城市</span><CityInput value={city} onChange={setCity} /></div>
      </div>
      <div class="sheet-foot"><button class="btn block" disabled={!(x.nameZh.trim() || x.nameEn.trim()) || !city} onClick={save}>保存</button></div>
    </>
  );
}

function mergeSheet(h: Hotel) {
  openSheet((close) => <Merge h={h} close={close} />, { full: true });
}
function Merge({ h, close }: { h: Hotel; close: () => void }) {
  const [q, setQ] = useState('');
  const [other, setOther] = useState<Hotel | null>(null);
  const [primary, setPrimary] = useState<ID>(h.id);
  const d = D.value;
  const list = Object.values(hotelsS.value).filter((x) => x.id !== h.id && (!q || [x.nameZh, x.nameEn, ...x.aliases, x.cityName].some((s) => norm(s).includes(norm(q)))));
  const doMerge = async () => {
    if (!other) return;
    const a = primary, b = primary === h.id ? other.id : h.id;
    if (!(await confirmDialog({ title: '确定合并？', message: `「${hotelDisplayName(hotelsS.value[b])}」的入住会全部转到「${hotelDisplayName(hotelsS.value[a])}」，名字会变成别名，然后重新编号。`, ok: '合并' }))) return;
    await mergeHotels(a, b);
    close();
    toast('已合并');
    nav(`/hotel/${a}`, { replace: true });
  };
  return (
    <>
      <SheetHead title="合并到另一家酒店" onClose={close} />
      <div class="sheet-body col gap-16">
        {!other ? (
          <>
            <div class="search"><Icon name="search" size={20} style={{ color: 'var(--text2)' }} /><input value={q} placeholder="搜要合并的酒店" onInput={(e) => setQ((e.target as HTMLInputElement).value)} /></div>
            <div class="col">
              {list.map((x) => (
                <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOther(x)}>
                  <div class="flex1"><div style={{ fontWeight: 600 }}>{hotelDisplayName(x)}</div><div class="t-cap">{[hotelSubName(x), x.cityName].filter(Boolean).join(' · ')}</div></div>
                  {d.hotelNumber[x.id] && <span class="tag">第{d.hotelNumber[x.id]}家</span>}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div class="t-cap">选一家作为主记录，另一家的入住全部转过去，别名合并。</div>
            {[h, other].map((x) => (
              <button class="row press" style={{ width: '100%', minHeight: 64, padding: '12px 16px', borderRadius: 16, gap: 12, textAlign: 'left', background: primary === x.id ? 'var(--btn-bg)' : 'var(--bg)', color: primary === x.id ? 'var(--btn-fg)' : 'var(--text)' }}
                onClick={() => setPrimary(x.id)}>
                <div class="flex1"><div style={{ fontWeight: 600 }}>{hotelDisplayName(x)}</div><div style={{ fontSize: 13, opacity: 0.7 }}>{[hotelSubName(x), x.cityName, d.hotelNumber[x.id] ? `第${d.hotelNumber[x.id]}家` : ''].filter(Boolean).join(' · ')}</div></div>
                {primary === x.id && <span style={{ fontSize: 13 }}>主记录</span>}
              </button>
            ))}
            <button class="link-btn" onClick={() => setOther(null)}>换一家</button>
          </>
        )}
      </div>
      {other && <div class="sheet-foot"><button class="btn block" onClick={doMerge}>合并</button></div>}
    </>
  );
}
