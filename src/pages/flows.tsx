// ＋记一笔：新入住（一屏一件事）、新旅行、退房流程、补档后归入旅行。
import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  D, hotelsS, newHotel, newStay, newTrip, patchStay, photosOf, putHotel, putStay, putStays, putTrip, realHotels, settingsS, staysS,
  todayS, tripsS, withResult, setCover,
} from '../data/store';
import { COUNTRY_CURRENCY, ENV_COLORS, RESULTS } from '../data/constants';
import { defaultTripName, overlaps, recommendTrips, stayStatus } from '../data/logic';
import { similarInCity, hotelDisplayName } from '../data/match';
import type { EnvColor, Hotel, ID, Stay, Trip, UpgradeResult } from '../data/types';
import { addDays, diffDays, fmtShortRange, localToday } from '../lib/dates';
import { Icon } from '../ui/icons';
import { Opts, Rating, SheetHead, TextInput, openSheet, toast } from '../ui/components';
import { addPhotosToStay, pickImages, Ph, PhotoGrid } from '../ui/photo';
import { nav } from '../ui/router';
import { CityInput, HotelNameInput, cityValOfHotel, draftNames, emptyHotelDraft, type CityVal, type HotelDraft } from './pickers';
import { runBackup } from './backupActions';

// ---------------- ＋ sheet ----------------
export function openAddSheet() {
  openSheet((close) => (
    <>
      <SheetHead title="记一笔" onClose={() => close()} />
      <div class="sheet-body col gap-12">
        {[
          { icon: 'bed', title: '新入住', sub: '正在住、马上要住或刚住完', fn: startNewStay },
          { icon: 'archive', title: '补档', sub: '连续录入以前住过的酒店', fn: startBackfill },
          { icon: 'plane', title: '新旅行', sub: '把几家酒店归成一趟旅行', fn: () => editTripSheet() },
        ].map((o) => (
          <button class="row press" style={{ padding: '16px', gap: 16, background: 'var(--bg)', borderRadius: 24, textAlign: 'left', width: '100%' }}
            onClick={() => { close(); setTimeout(o.fn, 120); }}>
            <span class="icon-btn" style={{ width: 48, height: 48 }}><Icon name={o.icon} /></span>
            <div class="flex1">
              <div style={{ fontSize: 17, fontWeight: 600 }}>{o.title}</div>
              <div class="t-cap">{o.sub}</div>
            </div>
            <Icon name="right" />
          </button>
        ))}
      </div>
    </>
  ));
}

export function startNewStay() {
  openSheet((close) => <NewStayWizard close={close} />, { full: true, dismissable: false });
}
export function startBackfill() {
  nav('/backfill');
}

/** create the hotel if needed; returns the hotel */
export async function ensureHotel(draft: HotelDraft, city: CityVal | null): Promise<Hotel> {
  if (draft.hotelId && hotelsS.value[draft.hotelId]) return hotelsS.value[draft.hotelId];
  const names = draftNames(draft);
  const c = city!;
  return putHotel(newHotel({
    ...names, group: draft.group, brand: draft.brand, cityId: c.cityId, cityName: c.cityName, state: c.state, stateCode: c.stateCode,
    country: c.country, countryName: c.countryName, region: c.region, lat: c.lat, lng: c.lng,
  }));
}

/** 「是同一家吗？」 */
export function confirmSameHotel(candidates: Hotel[]): Promise<Hotel | null | undefined> {
  return openSheet((close) => (
    <>
      <SheetHead title="是同一家吗？" />
      <div class="sheet-body">
        <div class="t-cap mb-8">这座城市里已经有名字相近的酒店</div>
        {candidates.map((h) => (
          <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => close(h)}>
            <div class="flex1">
              <div style={{ fontWeight: 600 }}>{hotelDisplayName(h)}</div>
              <div class="t-cap">{[h.nameEn && h.nameZh ? h.nameEn : '', h.cityName].filter(Boolean).join(' · ')}</div>
            </div>
            <span class="chip sm on static">是这家</span>
          </button>
        ))}
      </div>
      <div class="sheet-foot"><button class="btn secondary block" onClick={() => close(null)}>不是，新建一家</button></div>
    </>
  ), { dismissable: false });
}

type TripChoice = { type: 'existing'; id: ID } | { type: 'new'; name: string; color: EnvColor } | { type: 'none' };

export function nextEnvColor(): EnvColor {
  return ENV_COLORS[Object.keys(tripsS.value).length % ENV_COLORS.length].id;
}

function NewStayWizard({ close }: { close: () => void }) {
  const today = todayS.value;
  const [step, setStep] = useState(0);
  const [hist, setHist] = useState<number[]>([]);
  const [hotel, setHotel] = useState<HotelDraft>(emptyHotelDraft());
  const [city, setCity] = useState<CityVal | null>(null);
  const [checkIn, setIn] = useState(today);
  const [checkOut, setOut] = useState(addDays(today, 1));
  const [room, setRoom] = useState('');
  const [trip, setTrip] = useState<TripChoice | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const existing = hotel.hotelId ? hotelsS.value[hotel.hotelId] : null;
  const future = checkIn > today;
  const datesOk = !!checkIn && !!checkOut && checkOut > checkIn;
  const recs = useMemo(() => (datesOk ? recommendTrips(D.value, tripsS.value, checkIn, checkOut) : []), [checkIn, checkOut, datesOk]);
  const cityName = existing?.cityName ?? city?.cityName ?? '';
  useEffect(() => {
    if (step === 4 && !trip) setTrip(recs[0] ? { type: 'existing', id: recs[0].id } : { type: 'none' });
  }, [step]);

  const go = (n: number) => { setHist([...hist, step]); setStep(n); };
  const backStep = () => {
    if (!hist.length) return close();
    setStep(hist[hist.length - 1]);
    setHist(hist.slice(0, -1));
  };

  const next = async () => {
    if (step === 0) {
      if (existing) return go(2);
      if (hotel.cityGuess && !city) setCity(hotel.cityGuess);
      return go(1);
    }
    if (step === 1) {
      if (!city) return;
      const sim = similarInCity(hotel.name, hotel.brand, city, realHotels());
      if (sim.length) {
        const r = await confirmSameHotel(sim);
        if (r) setHotel({ ...hotel, hotelId: r.id });
      }
      return go(2);
    }
    if (step === 2) return go(3);
    if (step === 3) return go(4);
    if (step === 4) return go(5);
    if (step === 5) return save();
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const h = await ensureHotel(hotel, city);
      let tripId: ID | null = null;
      if (trip?.type === 'existing') tripId = trip.id;
      if (trip?.type === 'new') tripId = (await putTrip(newTrip({ name: trip.name || defaultTripName(checkIn, [h.cityName]), color: trip.color }))).id;
      const cur = COUNTRY_CURRENCY[h.country] ?? 'USD';
      const s = newStay({ hotelId: h.id, checkIn, checkOut, tripId, entry: 'live', finalRoom: room.trim() }, h.group, cur);
      if (future) s.review.bookedRoom = room.trim();
      await putStay(s);
      if (files.length) await addPhotosToStay(s.id, files);
      close();
      const st = stayStatus(s, todayS.value);
      if (st === 'active') nav(`/stay/${s.id}/live`);
      else nav(`/stay/${s.id}`);
      toast(st === 'upcoming' ? '已保存为即将入住' : '已保存');
    } finally {
      setSaving(false);
    }
  };

  const overlapping = datesOk
    ? Object.values(staysS.value).filter((s) => !s.cancelled && !s.sample && !s.approx && overlaps(s.checkIn, s.checkOut, checkIn, checkOut))
    : [];
  const canNext = [
    !!existing || hotel.name.trim().length > 0,
    !!city,
    datesOk,
    true,
    !!trip,
    true,
  ][step];
  const titles = ['住哪家酒店？', '在哪座城市？', '哪天入住，哪天退房？', future ? '订的什么房型？' : '住的什么房型？', '归到哪趟旅行？', '加几张照片'];
  const skippable = step === 3 || step === 5;

  return (
    <>
      <div class="sheet-head">
        <button class="icon-btn light" onClick={backStep} aria-label="上一步"><Icon name={hist.length ? 'left' : 'x'} /></button>
        <div class="flex1 center t-cap num">{step + 1} / 6</div>
        <span style={{ width: 44 }} />
      </div>
      <div class="sheet-body col gap-16" key={step} style={{ animation: 'fadeIn 200ms' }}>
        <div class="t-large">{titles[step]}</div>
        {step === 0 && (
          <HotelNameInput value={hotel} onChange={setHotel} autoFocus onPickExisting={(h) => { setHotel({ ...hotel, hotelId: h.id, name: hotelDisplayName(h) }); setCity(cityValOfHotel(h)); }} />
        )}
        {step === 0 && existing && (
          <div class="row" style={{ padding: '14px 16px', borderRadius: 16, background: 'var(--btn-bg)', color: 'var(--btn-fg)' }}>
            <Icon name="check" />
            <div class="flex1"><div style={{ fontWeight: 600 }}>{hotelDisplayName(existing)}</div><div style={{ fontSize: 13, opacity: 0.7 }}>{existing.cityName} · 以前住过</div></div>
            <button class="link-btn" style={{ color: 'inherit' }} onClick={() => setHotel({ ...hotel, hotelId: null })}>换一家</button>
          </div>
        )}
        {step === 1 && <CityInput value={city} onChange={setCity} />}
        {step === 2 && (
          <div class="col gap-16">
            <label class="field"><span class="field-label">入住</span>
              <input class="input" type="date" value={checkIn} onInput={(e) => { const v = (e.target as HTMLInputElement).value; setIn(v); if (v && checkOut <= v) setOut(addDays(v, 1)); }} />
            </label>
            <label class="field"><span class="field-label">退房</span>
              <input class="input" type="date" value={checkOut} min={checkIn ? addDays(checkIn, 1) : undefined} onInput={(e) => setOut((e.target as HTMLInputElement).value)} />
            </label>
            {datesOk ? (
              <div class="t-cap">
                {diffDays(checkIn, checkOut)} 晚 · {future ? '日期在未来，会保存为「即将入住」' : checkOut >= today && checkIn <= today ? '正在住，保存后进入「入住中」' : '已经住完，保存后进入退房流程'}
              </div>
            ) : (
              <div class="t-cap" style={{ color: 'var(--text)' }}>退房日期必须晚于入住日期</div>
            )}
            {overlapping.length > 0 && (
              <div class="banner" style={{ borderRadius: 16 }}>
                <Icon name="info" size={20} />
                <span class="flex1">和「{hotelDisplayName(hotelsS.value[overlapping[0].hotelId])}」的日期重叠了，仍然可以保存</span>
              </div>
            )}
          </div>
        )}
        {step === 3 && <TextInput value={room} onInput={setRoom} placeholder="例如：King Suite / 豪华江景大床房" autoFocus onEnter={next} />}
        {step === 4 && (
          <div class="col gap-8">
            {recs.map((t) => (
              <TripOption trip={t} on={trip?.type === 'existing' && trip.id === t.id} rec onClick={() => setTrip({ type: 'existing', id: t.id })} />
            ))}
            <button class={'row press'} style={optStyle(trip?.type === 'new')} onClick={() => setTrip({ type: 'new', name: defaultTripName(checkIn, [cityName]), color: nextEnvColor() })}>
              <Icon name="plus" /><span class="flex1">新建旅行</span>
            </button>
            {trip?.type === 'new' && (
              <div class="col gap-8" style={{ padding: '4px 0 8px' }}>
                <TextInput value={trip.name} onInput={(v) => setTrip({ ...trip, name: v })} placeholder="旅行名" />
                <ColorPick value={trip.color} onChange={(c) => setTrip({ ...trip, color: c })} />
              </div>
            )}
            <button class="row press" style={optStyle(trip?.type === 'none')} onClick={() => setTrip({ type: 'none' })}>
              <Icon name="minus" /><span class="flex1">不归入旅行</span>
            </button>
            {Object.values(tripsS.value).filter((t) => !recs.includes(t)).length > 0 && (
              <details>
                <summary class="t-cap" style={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>其他旅行</summary>
                <div class="col gap-8">
                  {Object.values(tripsS.value).filter((t) => !recs.includes(t)).map((t) => (
                    <TripOption trip={t} on={trip?.type === 'existing' && trip.id === t.id} onClick={() => setTrip({ type: 'existing', id: t.id })} />
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
        {step === 5 && (
          <div class="col gap-12">
            <div class="t-cap">建议用手机自带相机拍，原图会留在相册里；这里只存压缩版，最多 6 张。</div>
            <div class="pgrid">
              {files.map((f, i) => <LocalThumb file={f} onRemove={() => setFiles(files.filter((_, j) => j !== i))} />)}
              {files.length < 6 && (
                <button class="ph center press" style={{ aspectRatio: '1', borderRadius: 16, color: 'var(--text2)' }}
                  onClick={async () => { const fs = await pickImages(true); setFiles([...files, ...fs].slice(0, 6)); }}>
                  <Icon name="plus" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <div class="sheet-foot">
        {skippable && <button class="btn secondary" onClick={() => (step === 5 ? save() : (setRoom(''), go(4)))}>跳过</button>}
        <button class="btn flex1" disabled={!canNext || saving} onClick={next}>{step === 5 ? (saving ? '保存中…' : '保存') : '下一步'}</button>
      </div>
    </>
  );
}

const optStyle = (on: boolean) => ({
  width: '100%', minHeight: 56, padding: '12px 16px', borderRadius: 16, gap: 12, textAlign: 'left',
  background: on ? 'var(--btn-bg)' : 'var(--bg)', color: on ? 'var(--btn-fg)' : 'var(--text)',
});

function TripOption({ trip, on, rec, onClick }: { trip: Trip; on: boolean; rec?: boolean; onClick: () => void }) {
  const info = D.value.trips[trip.id];
  return (
    <button class="row press" style={optStyle(on)} onClick={onClick}>
      <span class={'env env-' + trip.color} style={{ width: 28, height: 28, padding: 0, borderRadius: 999, flex: '0 0 auto' }} />
      <div class="flex1">
        <div style={{ fontWeight: 600 }}>{trip.name}</div>
        <div style={{ fontSize: 13, opacity: 0.7 }}>{info?.start && info.end ? fmtShortRange(info.start, info.end) : '还没有入住'}{rec ? ' · 日期挨着，推荐' : ''}</div>
      </div>
      {on && <Icon name="check" />}
    </button>
  );
}

export function ColorPick({ value, onChange }: { value: EnvColor; onChange: (c: EnvColor) => void }) {
  return (
    <div class="row" style={{ gap: 12 }}>
      {ENV_COLORS.map((c) => (
        <button aria-label={c.label} onClick={() => onChange(c.id)} class="center" style={{ width: 44, height: 44 }}>
          <span class={'env env-' + c.id} style={{ width: 36, height: 36, padding: 0, borderRadius: 999, boxShadow: value === c.id ? '0 0 0 2px var(--card), 0 0 0 4px var(--text)' : 'none' }} />
        </button>
      ))}
    </div>
  );
}

function LocalThumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div class="ph" style={{ aspectRatio: '1', borderRadius: 16 }}>
      {url && <img src={url} alt="" />}
      <button class="icon-btn glass" style={{ position: 'absolute', right: 4, top: 4, width: 32, height: 32 }} onClick={onRemove} aria-label="移除"><Icon name="x" size={16} /></button>
    </div>
  );
}

// ---------------- 新旅行 / 编辑旅行 ----------------
export function editTripSheet(trip?: Trip): Promise<Trip | undefined> {
  return openSheet((close) => <TripEdit trip={trip} close={close} />, { full: true });
}
function TripEdit({ trip, close }: { trip?: Trip; close: (t?: Trip) => void }) {
  const [t, setT] = useState<Trip>(trip ?? newTrip({ name: '', color: nextEnvColor() }));
  const [comp, setComp] = useState((trip?.companions ?? []).join('、'));
  const photos = trip ? (D.value.trips[trip.id]?.stays ?? []).flatMap((s) => photosOf(s.id)) : [];
  const save = async () => {
    const companions = comp.split(/[、,，\s]+/).map((x) => x.trim()).filter(Boolean);
    const x = await putTrip({ ...t, name: t.name.trim() || '未命名旅行', companions });
    close(x);
    if (!trip) { toast('旅行已创建'); nav(`/trip/${x.id}`); }
  };
  return (
    <>
      <SheetHead title={trip ? '编辑旅行' : '新旅行'} onClose={() => close()} />
      <div class="sheet-body col gap-24">
        <label class="field"><span class="field-label">旅行名</span>
          <TextInput value={t.name} onInput={(v) => setT({ ...t, name: v })} placeholder="例如：2026年3月·东京京都" autoFocus={!trip} />
        </label>
        <div class="field"><span class="field-label">封套色</span><ColorPick value={t.color} onChange={(c) => setT({ ...t, color: c })} /></div>
        <div class="field"><span class="field-label">封面</span>
          {photos.length ? (
            <div class="pgrid">
              {photos.map((p) => (
                <Ph id={p.id} onClick={() => setT({ ...t, coverPhotoId: t.coverPhotoId === p.id ? null : p.id })}
                  style={{ boxShadow: t.coverPhotoId === p.id ? 'inset 0 0 0 3px var(--text)' : 'none' }}>
                  {t.coverPhotoId === p.id && <span class="tag" style={{ position: 'absolute', left: 6, top: 6 }}>封面</span>}
                </Ph>
              ))}
            </div>
          ) : <div class="t-cap">把入住归进这趟旅行后，就可以从它们的照片里选封面；没选的话自动用第一家酒店的封面。</div>}
        </div>
        <label class="field"><span class="field-label">一句话描述</span>
          <TextInput value={t.desc} onInput={(v) => setT({ ...t, desc: v })} placeholder="这趟旅行的一句话" />
        </label>
        <label class="field"><span class="field-label">同行的人</span>
          <TextInput value={comp} onInput={setComp} placeholder="用顿号或空格分开" />
        </label>
      </div>
      <div class="sheet-foot"><button class="btn block" onClick={save}>{trip ? '保存' : '创建旅行'}</button></div>
    </>
  );
}

// ---------------- 补档后归入一趟旅行 ----------------
export function assignTripSheet(stayIds: ID[]) {
  return openSheet((close) => <AssignTrip stayIds={stayIds} close={close} />, { full: true });
}
function AssignTrip({ stayIds, close }: { stayIds: ID[]; close: () => void }) {
  const stays = stayIds.map((id) => staysS.value[id]).filter(Boolean) as Stay[];
  const [sel, setSel] = useState<Set<ID>>(new Set(stayIds));
  const [choice, setChoice] = useState<TripChoice>(() => {
    const first = stays.slice().sort((a, b) => (a.checkIn < b.checkIn ? -1 : 1))[0];
    return { type: 'new', name: first ? defaultTripName(first.checkIn, stays.map((s) => hotelsS.value[s.hotelId]?.cityName)) : '', color: nextEnvColor() };
  });
  const apply = async () => {
    let tripId: ID | null = null;
    if (choice.type === 'existing') tripId = choice.id;
    if (choice.type === 'new') tripId = (await putTrip(newTrip({ name: choice.name || '未命名旅行', color: choice.color }))).id;
    if (tripId) await putStays(stays.filter((s) => sel.has(s.id)).map((s) => ({ ...s, tripId })));
    close();
    toast('已归入旅行');
  };
  return (
    <>
      <SheetHead title="把刚才录的归到一趟旅行？" onClose={close} />
      <div class="sheet-body col gap-16">
        <div class="col">
          {stays.map((s) => (
            <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => { const n = new Set(sel); n.has(s.id) ? n.delete(s.id) : n.add(s.id); setSel(n); }}>
              <span class="check-box" style={sel.has(s.id) ? { background: 'var(--btn-bg)', boxShadow: 'none' } : undefined}>{sel.has(s.id) && <Icon name="check" size={16} stroke={2} />}</span>
              <div class="flex1"><div style={{ fontWeight: 600 }}>{hotelDisplayName(hotelsS.value[s.hotelId])}</div><div class="t-cap">{hotelsS.value[s.hotelId]?.cityName} · {s.approx ? s.checkIn.slice(0, 7) : fmtShortRange(s.checkIn, s.checkOut)}</div></div>
            </button>
          ))}
        </div>
        <button class="row press" style={optStyle(choice.type === 'new')} onClick={() => setChoice({ type: 'new', name: choice.type === 'new' ? choice.name : '', color: nextEnvColor() })}>
          <Icon name="plus" /><span class="flex1">新建旅行</span>
        </button>
        {choice.type === 'new' && (
          <div class="col gap-8">
            <TextInput value={choice.name} onInput={(v) => setChoice({ ...choice, name: v })} placeholder="旅行名" />
            <ColorPick value={choice.color} onChange={(c) => setChoice({ ...choice, color: c })} />
          </div>
        )}
        {Object.values(tripsS.value).map((t) => (
          <TripOption trip={t} on={choice.type === 'existing' && choice.id === t.id} onClick={() => setChoice({ type: 'existing', id: t.id })} />
        ))}
      </div>
      <div class="sheet-foot">
        <button class="btn secondary" onClick={close}>不用了</button>
        <button class="btn flex1" disabled={!sel.size} onClick={apply}>归入旅行</button>
      </div>
    </>
  );
}

// ---------------- 退房流程 (§5.7) ----------------
export function runCheckoutFlow(stayId: ID) {
  const s = staysS.value[stayId];
  if (!s) return;
  if (!s.flowDone) patchStay(stayId, (x) => ({ ...x, flowDone: true }));
  openSheet((close) => <CheckoutFlow stayId={stayId} close={close} />, { full: true, dismissable: false });
}
function CheckoutFlow({ stayId, close }: { stayId: ID; close: () => void }) {
  const s0 = staysS.value[stayId];
  const steps = useMemo(() => {
    const out: ('cover' | 'upgrade' | 'rating' | 'backup')[] = [];
    if (!s0.coverPhotoId) out.push('cover');
    if (!s0.review.result || s0.review.result === 'pending') out.push('upgrade');
    out.push('rating', 'backup');
    return out;
  }, []);
  const [i, setI] = useState(0);
  const s = staysS.value[stayId];
  if (!s) return null;
  const step = steps[i];
  const next = () => (i + 1 < steps.length ? setI(i + 1) : close());
  const pending = s0.review.result === 'pending';
  const resultOpts = RESULTS.filter((r) => r.id !== 'pending' && (!pending || ['higher', 'suite', 'premiumSuite'].includes(r.id)));
  const titles = { cover: '选一张封面', upgrade: pending ? '具体升到了什么？' : '这次升级了吗？', rating: '给这次入住打个分', backup: '备份一下吧' };
  return (
    <>
      <div class="sheet-head">
        <div class="flex1 t-cap num">退房 · {i + 1} / {steps.length}</div>
        <button class="link-btn t-cap" onClick={close}>全部跳过</button>
      </div>
      <div class="sheet-body col gap-16" key={step} style={{ animation: 'fadeIn 200ms' }}>
        <div class="t-large">{titles[step]}</div>
        {step === 'cover' && (
          <>
            <div class="t-cap">点一张照片设为封面；还没照片的话先加几张。</div>
            {photosOf(stayId).length > 0 && (
              <div class="pgrid">
                {photosOf(stayId).map((p) => (
                  <Ph id={p.id} onClick={() => setCover(stayId, p.id)} style={{ boxShadow: s.coverPhotoId === p.id ? 'inset 0 0 0 3px var(--text)' : 'none' }}>
                    {s.coverPhotoId === p.id && <span class="tag" style={{ position: 'absolute', left: 6, top: 6 }}>封面</span>}
                  </Ph>
                ))}
              </div>
            )}
            {photosOf(stayId).length < 6 && <PhotoGridAdd stayId={stayId} />}
          </>
        )}
        {step === 'upgrade' && (
          <>
            <Opts options={resultOpts} value={s.review.result} onChange={(v: UpgradeResult) => putStay(withResult(s, v))} />
            <label class="field mt-8"><span class="field-label">最终房型</span>
              <TextInput value={s.finalRoom} onInput={(v) => putStay({ ...s, finalRoom: v })} placeholder={s.review.bookedRoom || '实际住的房型'} />
            </label>
          </>
        )}
        {step === 'rating' && <Rating value={s.rating} onChange={(v) => putStay({ ...s, rating: v })} />}
        {step === 'backup' && (
          <>
            <div class="t-cap">数据只存在这台手机上。备份到「文件」或 iCloud，换手机或误删时能找回来。</div>
            <button class="btn block" onClick={async () => { await runBackup('quick'); next(); }}>快速备份（文字，不含照片）</button>
            <button class="btn secondary block" onClick={async () => { await runBackup('full'); next(); }}>完整备份（含照片）</button>
          </>
        )}
      </div>
      <div class="sheet-foot">
        <button class="btn secondary" onClick={next}>{step === 'backup' ? '稍后' : '跳过'}</button>
        <button class="btn flex1" onClick={next}>{i + 1 < steps.length ? '下一步' : '完成'}</button>
      </div>
    </>
  );
}
function PhotoGridAdd({ stayId }: { stayId: ID }) {
  return (
    <button class="btn secondary" onClick={async () => {
      const fs = await pickImages(true);
      if (!fs.length) return;
      const ids = await addPhotosToStay(stayId, fs);
      if (ids[0] && !staysS.value[stayId]?.coverPhotoId) await setCover(stayId, ids[0]);
    }}>
      <Icon name="image" size={20} />从相册添加照片
    </button>
  );
}
export { PhotoGrid };
