import { D, displayCover, hotelsS, tripPhotos, tripsS } from '../data/store';
import type { Stay, Trip } from '../data/types';
import { fmtRange, fmtShortRange, fmtYM } from '../lib/dates';
import { hotelDisplayName } from '../data/match';
import { Ph } from './photo';
import { nav } from './router';
import { Icon } from './icons';
import type { StayKind } from '../data/logic';
import { useLongPress } from './lift';

export function kindText(k: StayKind | undefined, long = false): string {
  if (!k) return '';
  switch (k.k) {
    case 'new': return `第${k.n}家`;
    case 'upcomingNew': return `预计第${k.n}家`;
    case 'revisit': return long ? `回访·第${k.visit}次` : '回访';
    case 'backfill': return '补档';
    case 'sample': return '示例';
  }
}

export function stayDateText(s: Stay, nights: number, withYear = true): string {
  if (s.approx) return `${fmtYM(s.checkIn)} · ${nights}晚`;
  return `${fmtRange(s.checkIn, s.checkOut, withYear)} · ${nights}晚`;
}

export function KindTag({ stay, long, glass }: { stay: Stay; long?: boolean; glass?: boolean }) {
  const d = D.value;
  const k = d.kind[stay.id];
  const st = d.status[stay.id];
  return (
    <span class="row" style={{ gap: 6 }}>
      {k && <span class={'tag' + (glass ? ' glass' : '')}>{kindText(k, long)}</span>}
      {st === 'cancelled' && <span class={'tag ' + (glass ? 'glass' : 'light')}>已取消</span>}
      {st === 'upcoming' && <span class={'tag ' + (glass ? 'glass' : 'light')}>即将入住</span>}
      {st === 'active' && <span class={'tag ' + (glass ? 'glass' : 'light')}>入住中</span>}
    </span>
  );
}

/** 单独入住卡片：大圆角大图 + 下方信息 */
export function StayCard({ stay, onClick, onLongPress }: { stay: Stay; onClick?: () => void; onLongPress?: (el: HTMLElement) => void }) {
  const h = hotelsS.value[stay.hotelId];
  const d = D.value;
  const lp = useLongPress(onLongPress);
  if (!h) return null;
  const nights = d.nights[stay.id] ?? 0;
  const cover = displayCover(stay);
  return (
    <div class="press" {...lp} onClick={onClick ?? (() => nav(`/stay/${stay.id}`))} style={{ opacity: d.status[stay.id] === 'cancelled' ? 0.55 : 1 }}>
      <Ph id={cover} text={hotelDisplayName(h)} style={{ aspectRatio: '4 / 3' }}>
        <div style={{ position: 'absolute', left: 12, top: 12 }}><KindTag stay={stay} glass={!!cover} /></div>
      </Ph>
      <div style={{ padding: '10px 4px 0' }}>
        <div class="row-between">
          <div class="ellipsis" style={{ fontSize: 17, fontWeight: 600 }}>{hotelDisplayName(h)}</div>
          {stay.rating != null && <div class="num t-cap-strong">{stay.rating}/10</div>}
        </div>
        <div class="t-cap ellipsis">
          {[h.cityName, stayDateText(stay, nights), stay.finalRoom || stay.review.bookedRoom].filter(Boolean).join(' · ')}
        </div>
      </div>
    </div>
  );
}

/** compact row (lists in sheets, hotel page) */
export function StayRow({ stay, showHotel = true }: { stay: Stay; showHotel?: boolean }) {
  const h = hotelsS.value[stay.hotelId];
  const d = D.value;
  if (!h) return null;
  return (
    <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav(`/stay/${stay.id}`)}>
      <Ph id={displayCover(stay)} style={{ width: 56, height: 56, borderRadius: 14, flex: '0 0 auto' }} />
      <div class="flex1">
        <div class="ellipsis" style={{ fontWeight: 600 }}>{showHotel ? hotelDisplayName(h) : stayDateText(stay, d.nights[stay.id] ?? 0)}</div>
        <div class="t-cap ellipsis">{showHotel ? stayDateText(stay, d.nights[stay.id] ?? 0) : stay.finalRoom || stay.review.bookedRoom || '—'}</div>
      </div>
      <KindTag stay={stay} />
    </button>
  );
}

/** 旅行合集卡片：粉彩封套 + 横向拼 3 张照片（不够用酒店名文字块补） */
export function TripCard({ trip, onLongPress }: { trip: Trip; onLongPress?: (el: HTMLElement) => void }) {
  const d = D.value;
  const lp = useLongPress(onLongPress);
  const info = d.trips[trip.id];
  const photos = tripPhotos(trip.id, 3);
  const stays = info?.live ?? [];
  const fillers = stays.map((s) => hotelDisplayName(hotelsS.value[s.hotelId]));
  const cells = [0, 1, 2].map((i) => ({ id: photos[i] ?? null, text: photos[i] ? '' : fillers[i - photos.length] ?? fillers[i] ?? trip.name }));
  return (
    <div class={'env press env-' + trip.color} {...lp} onClick={() => nav(`/trip/${trip.id}`)}>
      <div class="env-strip">
        {cells.map((c) => <Ph id={c.id} text={c.text} />)}
      </div>
      <div class="env-meta">
        <div class="ellipsis" style={{ fontSize: 17, fontWeight: 600 }}>{trip.name || '未命名旅行'}</div>
        <div class="t-cap">
          {info?.start && info.end ? fmtShortRange(info.start, info.end) : '还没有入住'} · {info?.hotels ?? 0}家 {info?.nights ?? 0}晚
        </div>
      </div>
    </div>
  );
}

/** 最近住过：横向滑动的大图卡片，毛玻璃信息条叠在照片上 */
export function PhotoTile({ stay, width = 236, onLongPress }: { stay: Stay; width?: number; onLongPress?: (el: HTMLElement) => void }) {
  const h = hotelsS.value[stay.hotelId];
  const d = D.value;
  const lp = useLongPress(onLongPress);
  if (!h) return null;
  const cover = displayCover(stay);
  return (
    <div class="press" style={{ width }} {...lp} onClick={() => nav(`/stay/${stay.id}`)}>
      <Ph id={cover} text={cover ? '' : hotelDisplayName(h)} style={{ width, height: Math.round(width * 1.25) }} textCenter>
        <div style={{ position: 'absolute', left: 10, top: 10 }}><KindTag stay={stay} glass /></div>
        <div class="glass" style={{ position: 'absolute', left: 8, right: 8, bottom: 8, borderRadius: 18, padding: '10px 12px' }}>
          <div class="ellipsis" style={{ fontWeight: 600, fontSize: 15 }}>{hotelDisplayName(h)}</div>
          <div class="ellipsis" style={{ fontSize: 12, opacity: 0.75 }}>{h.cityName} · {stayDateText(stay, d.nights[stay.id] ?? 0, true)}</div>
        </div>
      </Ph>
    </div>
  );
}

export function TripRow({ trip }: { trip: Trip }) {
  const info = D.value.trips[trip.id];
  return (
    <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav(`/trip/${trip.id}`)}>
      <div class={'env env-' + trip.color} style={{ width: 56, height: 56, padding: 0, borderRadius: 14 }} />
      <div class="flex1">
        <div class="ellipsis" style={{ fontWeight: 600 }}>{trip.name}</div>
        <div class="t-cap">{info?.start && info.end ? fmtShortRange(info.start, info.end) : '还没有入住'} · {info?.hotels ?? 0}家 {info?.nights ?? 0}晚</div>
      </div>
      <Icon name="right" />
    </button>
  );
}

export const tripOf = (s: Stay) => (s.tripId ? tripsS.value[s.tripId] : undefined);
