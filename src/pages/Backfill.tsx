// §5.9 补档连续录入
import { useState } from 'preact/hooks';
import { hotelsS, newStay, putStay, realHotels, todayS } from '../data/store';
import { COUNTRY_CURRENCY } from '../data/constants';
import { similarInCity, hotelDisplayName } from '../data/match';
import type { ID } from '../data/types';
import { addDays, diffDays, yearOf } from '../lib/dates';
import { BackButton, NumInput, TextInput, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { back } from '../ui/router';
import { CityInput, HotelNameInput, cityValOfHotel, emptyHotelDraft, type CityVal } from './pickers';
import { assignTripSheet, confirmSameHotel, ensureHotel } from './flows';

const pad = (n: number) => String(n).padStart(2, '0');

export function Backfill() {
  const today = todayS.value;
  const [ids, setIds] = useState<ID[]>([]);
  const [formKey, setFormKey] = useState(0);
  const [hotel, setHotel] = useState(emptyHotelDraft());
  const [city, setCity] = useState<CityVal | null>(null);
  const [approx, setApprox] = useState(false);
  const [checkIn, setIn] = useState('');
  const [checkOut, setOut] = useState('');
  const [year, setYear] = useState(yearOf(today));
  const [month, setMonth] = useState<number | null>(null);
  const [nights, setNights] = useState<number | null>(1);
  const [room, setRoom] = useState('');
  const [saving, setSaving] = useState(false);
  const existing = hotel.hotelId ? hotelsS.value[hotel.hotelId] : null;

  const curYM = today.slice(0, 7);
  const approxIn = month ? `${year}-${pad(month)}-01` : '';
  const datesOk = approx
    ? !!month && !!nights && nights > 0 && `${year}-${pad(month)}` <= curYM
    : !!checkIn && !!checkOut && checkOut > checkIn && checkOut <= today;
  const canSave = (existing || (hotel.name.trim() && city)) && datesOk && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      let draft = hotel;
      if (!existing && city) {
        const sim = similarInCity(hotel.name, hotel.brand, city, realHotels());
        if (sim.length) {
          const r = await confirmSameHotel(sim);
          if (r) draft = { ...hotel, hotelId: r.id };
        }
      }
      const h = await ensureHotel(draft, city);
      const s = newStay(
        {
          hotelId: h.id, entry: 'backfill', flowDone: true, finalRoom: room.trim(),
          checkIn: approx ? approxIn : checkIn,
          checkOut: approx ? addDays(approxIn, nights || 1) : checkOut,
          approx, approxNights: approx ? nights : null,
        },
        h.group,
        COUNTRY_CURRENCY[h.country] ?? 'USD',
      );
      await putStay(s);
      setIds([...ids, s.id]);
      toast(`已录：${hotelDisplayName(h)}`);
      // 城市和年份沿用上一条
      setCity(cityValOfHotel(h));
      if (!approx) { setYear(yearOf(checkIn)); setIn(checkOut); setOut(addDays(checkOut, 1) <= today ? addDays(checkOut, 1) : ''); }
      setHotel(emptyHotelDraft());
      setRoom('');
      setFormKey(formKey + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const finish = async () => {
    if (ids.length >= 1) await assignTripSheet(ids);
    back('/timeline');
  };

  return (
    <div class="page no-nav" style={{ paddingBottom: 'calc(110px + var(--sab))' }}>
      <div class="page-head row-between">
        <BackButton onClick={finish} />
        <span class="chip sm on static num">本次已录 {ids.length} 家</span>
        <button class="link-btn" onClick={finish}>完成</button>
      </div>
      <div class="px col gap-24" key={formKey}>
        <div>
          <div class="t-large">补档</div>
          <div class="t-cap mt-8">一屏录一家，城市和年份会沿用上一条，方便同一趟旅行连着录。</div>
        </div>
        <div class="field"><span class="field-label">酒店</span>
          <HotelNameInput value={hotel} onChange={(d) => { setHotel(d); if (d.cityGuess && !city) setCity(d.cityGuess); }}
            onPickExisting={(h) => { setHotel({ ...hotel, hotelId: h.id, name: hotelDisplayName(h) }); setCity(cityValOfHotel(h)); }} autoFocus />
          {existing && <div class="t-cap">已选用以前住过的「{hotelDisplayName(existing)}」 <button class="link-btn t-cap" onClick={() => setHotel({ ...hotel, hotelId: null })}>换一家</button></div>}
        </div>
        {!existing && (
          <div class="field"><span class="field-label">城市</span><CityInput value={city} onChange={setCity} /></div>
        )}
        <div class="field">
          <div class="row-between">
            <span class="field-label">日期</span>
            <button class="row press" style={{ minHeight: 44, gap: 8 }} onClick={() => setApprox(!approx)}>
              <span class="check-box" style={approx ? { background: 'var(--btn-bg)', boxShadow: 'none' } : undefined}>{approx && <Icon name="check" size={16} stroke={2} />}</span>
              <span style={{ fontSize: 15 }}>日期是大概的</span>
            </button>
          </div>
          {approx ? (
            <div class="col gap-12">
              <div class="row gap-8">
                <div class="flex1"><NumInput value={year} decimals={false} onChange={(v) => setYear(v ?? yearOf(today))} placeholder="年" /></div>
                <select class="select flex1" value={month ?? ''} onChange={(e) => setMonth(Number((e.target as HTMLSelectElement).value) || null)}>
                  <option value="">月</option>
                  {Array.from({ length: 12 }, (_, i) => <option value={i + 1}>{i + 1}月</option>)}
                </select>
              </div>
              <div class="row gap-8"><div class="flex1"><NumInput value={nights} decimals={false} onChange={setNights} placeholder="住了几晚" /></div><span class="t-cap">晚</span></div>
            </div>
          ) : (
            <div class="col gap-12">
              <input class="input" type="date" value={checkIn} max={addDays(today, -1)} onInput={(e) => { const v = (e.target as HTMLInputElement).value; setIn(v); if (v && (!checkOut || checkOut <= v)) setOut(addDays(v, 1)); }} />
              <input class="input" type="date" value={checkOut} max={today} onInput={(e) => setOut((e.target as HTMLInputElement).value)} />
              {checkIn && checkOut && (
                <div class="t-cap">{checkOut <= checkIn ? '退房日期必须晚于入住日期' : checkOut > today ? '补档的日期不能晚于今天' : `${diffDays(checkIn, checkOut)} 晚`}</div>
              )}
            </div>
          )}
        </div>
        <div class="field"><span class="field-label">房型（可以不填）</span>
          <TextInput value={room} onInput={setRoom} placeholder="例如：Park King" onEnter={save} />
        </div>
      </div>
      <div class="sticky-foot solid">
        <button class="btn block" disabled={!canSave} onClick={save}>{saving ? '保存中…' : '保存并录下一家'}</button>
      </div>
    </div>
  );
}
