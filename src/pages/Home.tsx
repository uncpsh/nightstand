import { useMemo, useRef } from 'preact/hooks';
import { D, deleteSampleData, hotelsS, settingsS, staysS, todayS, tripsS, updateUi } from '../data/store';
import { cityKey, mapRegionKey, nightIndex } from '../data/logic';
import { hotelDisplayName } from '../data/match';
import { MapView, VIEWS, type MapApi, type MapDot } from '../ui/MapView';
import { PhotoTile, StayCard, TripCard, StayRow } from '../ui/cards';
import { confirmDialog, openSheet, SheetHead, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { TiltedStack } from '../ui/illustrations';
import { nav } from '../ui/router';
import type { Hotel, Stay } from '../data/types';
import { diffDays } from '../lib/dates';
import { startNewStay, startBackfill } from './flows';
import { runBackup } from './backupActions';
import { stayLift, tripLift } from './Timeline';
import { bump, RollNum } from '../ui/RollNum';

export function needsBackupReminder(): boolean {
  const s = settingsS.value;
  const hasReal = Object.values(staysS.value).some((x) => !x.sample);
  if (!hasReal) return false;
  const last = s.lastBackupAt ? Date.parse(s.lastBackupAt) : s.ui.onboardedAt ? Date.parse(s.ui.onboardedAt) : 0;
  const changed = s.ui.lastChangeAt ? Date.parse(s.ui.lastChangeAt) : 0;
  if (!changed || (s.lastBackupAt && changed <= last)) return false;
  if (Date.now() - last < 7 * 86400000) return false;
  if (s.ui.backupSnoozeUntil && Date.now() < Date.parse(s.ui.backupSnoozeUntil)) return false;
  return true;
}

function hotelsSheet(title: string, hotels: Hotel[]) {
  const d = D.value;
  openSheet((close) => (
    <>
      <SheetHead title={title} onClose={() => close()} />
      <div class="sheet-body">
        {hotels.map((h) => {
          const stays = (d.staysByHotel[h.id] || []).filter((s) => d.footprint.includes(s));
          const nights = stays.reduce((a, s) => a + (d.nights[s.id] || 0), 0);
          return (
            <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => { close(); nav(`/hotel/${h.id}`); }}>
              <div class="flex1">
                <div style={{ fontWeight: 600 }}>{hotelDisplayName(h)}</div>
                <div class="t-cap">{h.cityName} · 住过 {stays.length} 次 · {nights} 晚</div>
              </div>
              {d.hotelNumber[h.id] && <span class="tag">第{d.hotelNumber[h.id]}家</span>}
              <Icon name="right" />
            </button>
          );
        })}
      </div>
    </>
  ));
}

export function Home() {
  const d = D.value;
  const hotels = hotelsS.value;
  const trips = tripsS.value;
  const settings = settingsS.value;
  const today = todayS.value;
  const apiRef = useRef<MapApi | null>(null);
  const mapH = Math.max(300, Math.min(440, Math.round(window.innerHeight * 0.5)));

  const { visited, dots, fitKey } = useMemo(() => {
    const visited = new Set<string>();
    const byCity = new Map<string, { h: Hotel; n: number }>();
    for (const s of d.footprint) {
      const h = hotels[s.hotelId];
      visited.add(mapRegionKey(h));
      if (h.lat == null || h.lng == null) continue;
      const k = cityKey(h);
      const cur = byCity.get(k);
      byCity.set(k, { h: cur?.h ?? h, n: (cur?.n ?? 0) + 1 });
    }
    const dots: MapDot[] = Array.from(byCity.entries()).map(([key, v]) => ({ key, lng: v.h.lng!, lat: v.h.lat!, big: v.n >= 3 }));
    return { visited, dots, fitKey: dots.map((x) => x.key).sort().join('|') };
  }, [d, hotels]);

  const hasSample = Object.values(staysS.value).some((s) => s.sample);
  const anyStay = Object.keys(staysS.value).length > 0;
  const active = d.active[0];
  const recent = Object.values(staysS.value)
    .filter((s) => (d.status[s.id] === 'done' || d.status[s.id] === 'active') && hotels[s.hotelId])
    .sort((a, b) => (a.checkIn < b.checkIn ? 1 : -1))
    .slice(0, 3);
  const nextUp: Stay | undefined = d.upcoming.filter((s) => !s.sample)[0] ?? d.upcoming[0];
  const nextTrip = nextUp?.tripId ? trips[nextUp.tripId] : undefined;
  const showBackup = needsBackupReminder();

  const onRegion = (key: string, name: string) => {
    const hs = Array.from(new Set(d.footprint.filter((s) => mapRegionKey(hotels[s.hotelId]) === key).map((s) => s.hotelId))).map((id) => hotels[id]);
    if (hs.length) hotelsSheet(name, hs);
  };
  const onDot = (key: string) => {
    const hs = Array.from(new Set(d.footprint.filter((s) => cityKey(hotels[s.hotelId]) === key).map((s) => s.hotelId))).map((id) => hotels[id]);
    if (hs.length) hotelsSheet(hs[0].cityName || '这座城市', hs);
  };

  return (
    <div class="page">
      <div style={{ position: 'relative' }}>
        <MapView visited={visited} dots={dots} height={mapH} onRegion={onRegion} onDot={onDot} apiRef={apiRef} autoFitKey={fitKey} />
        <div class="col gap-8" style={{ position: 'absolute', left: 16, right: 16, top: 'calc(var(--sat) + 12px)', pointerEvents: 'none' }}>
          {active && (
            <button class="glass row press" style={{ pointerEvents: 'auto', alignSelf: 'flex-start', height: 44, padding: '0 16px', borderRadius: 999, fontWeight: 600, fontSize: 15, maxWidth: '100%' }}
              onClick={() => nav(`/stay/${active.id}/live`)}>
              <span class="badge-dot" />
              <span class="ellipsis">{hotelDisplayName(hotels[active.hotelId])} · 第{nightIndex(active, today)}晚</span>
              <Icon name="right" size={18} />
            </button>
          )}
          {hasSample && (
            <div class="banner" style={{ pointerEvents: 'auto' }}>
              <Icon name="info" size={20} />
              <span class="flex1">这是示例数据</span>
              <button class="btn small" onClick={async () => {
                if (await confirmDialog({ title: '删除示例数据？', message: '只删除两条示例入住，你自己记的内容不受影响。', ok: '删除', danger: true })) {
                  await deleteSampleData();
                  toast('示例数据已删除');
                }
              }}>一键删除</button>
            </div>
          )}
          {showBackup && (
            <div class="banner" style={{ pointerEvents: 'auto' }}>
              <Icon name="archive" size={20} />
              <span class="flex1">超过 7 天没备份了</span>
              <button class="btn small secondary" onClick={() => updateUi({ backupSnoozeUntil: new Date(Date.now() + 2 * 86400000).toISOString() })}>稍后</button>
              <button class="btn small" onClick={() => runBackup('quick')}>备份</button>
            </div>
          )}
        </div>
        <div class="row" style={{ position: 'absolute', left: 16, bottom: 44, gap: 8 }}>
          <button class="chip" onClick={() => apiRef.current?.reset()}>全球</button>
          <button class="chip" onClick={() => apiRef.current?.zoomTo(VIEWS.us)}>美国</button>
          <button class="chip" onClick={() => apiRef.current?.zoomTo(VIEWS.asia)}>亚洲</button>
        </div>
      </div>

      <div class="card" style={{ marginTop: -28, position: 'relative', borderRadius: 28, padding: '20px 0 24px' }}>
        {!anyStay ? (
          <div class="px" style={{ textAlign: 'center' }}>
            <TiltedStack items={[0, 1, 2]} />
            <div class="t-large mt-16">从第一家酒店开始</div>
            <div class="t-cap mt-8">记下住过的每一家，地图会一点点变黑</div>
            <button class="btn block mt-24" onClick={startNewStay}>记录第一家酒店</button>
            <button class="btn secondary block mt-8" onClick={startBackfill}>补档以前住过的</button>
          </div>
        ) : (
          <>
            <div class="px row-between">
              <div class="t-title">我的足迹</div>
              <button class="chip sm on" onClick={() => nav('/stats')}><span>挑战 第<RollNum k="challenge" value={d.maxNumber} onUp={(el) => bump(el.closest('.chip'))} />/100家</span></button>
            </div>
            <div class="px stat-grid mt-16">
              {([
                ['countries', '国家/地区', d.totals.countries],
                ['cities', '城市', d.totals.cities],
                ['hotels', '酒店', d.totals.hotels],
                ['nights', '晚', d.totals.nights],
              ] as const).map(([k, l, v]) => (
                <div>
                  <div class="big-num"><RollNum k={k} value={v} /></div>
                  <div class="lbl">{l}</div>
                </div>
              ))}
            </div>

            {nextUp && (
              <div class="px">
                <div class="section-title"><h3>即将出发</h3><span class="t-cap">还有 {Math.max(0, diffDays(today, nextUp.checkIn))} 天</span></div>
                {nextTrip ? <TripCard trip={nextTrip} onLongPress={tripLift(nextTrip)} /> : <StayRow stay={nextUp} />}
              </div>
            )}

            {recent.length > 0 && (
              <>
                <div class="px section-title"><h3>最近住过</h3><button class="link-btn t-cap" onClick={() => nav('/timeline')}>全部</button></div>
                <div class="hscroll">
                  {recent.map((s) => <PhotoTile stay={s} onLongPress={stayLift(s)} />)}
                </div>
              </>
            )}
            {!recent.length && !nextUp && (
              <div class="px mt-24"><StayCard stay={Object.values(staysS.value)[0]} onLongPress={stayLift(Object.values(staysS.value)[0])} /></div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
