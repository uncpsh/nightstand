import { signal } from '@preact/signals';
import { D, deleteStay, deleteTrip, hotelsS, restore, staysS, tripsS } from '../data/store';
import { GROUPS, REGIONS, groupLabel, regionLabel } from '../data/constants';
import { brandById } from '../data/brands';
import type { Group, Region, Stay, Trip } from '../data/types';
import { StayCard, TripCard } from '../ui/cards';
import { confirmDialog, openSheet, SheetHead, SwipeRow, toast, Opts, Empty } from '../ui/components';
import { Icon } from '../ui/icons';
import { yearOf } from '../lib/dates';
import { norm } from '../lib/util';
import { assignTripSheet, editTripSheet, startNewStay } from './flows';
import { editStaySheet } from './StayDetail';
import { openLiftMenu } from '../ui/lift';
import { LargeTitle } from '../ui/LargeTitle';
import { nav } from '../ui/router';

type KindF = 'new' | 'revisit' | 'backfill';
interface Filter { q: string; special: 'all' | 'upcoming' | 'cancelled'; year: number | null; region: Region | null; group: Group | null; kind: KindF | null }
const filterS = signal<Filter>({ q: '', special: 'all', year: null, region: null, group: null, kind: null });

export async function deleteStayWithUndo(s: Stay) {
  const d = D.value;
  if (s.xhs.locked) {
    const ok1 = await confirmDialog({ title: '这条入住的编号已锁定', message: `第${s.xhs.lockedNumber}家已经发布过。删除后锁定段里会出现空号。`, ok: '继续删除', danger: true });
    if (!ok1) return false;
    const ok2 = await confirmDialog({ title: '确定删除？', message: '再确认一次：删除这条已锁定编号的入住。', ok: '删除', danger: true });
    if (!ok2) return false;
  }
  void d;
  const snap = await deleteStay(s.id);
  toast('已删除', { label: '撤销', fn: () => restore(snap) }, 5000);
  return true;
}

export async function deleteTripWithUndo(t: Trip) {
  const snap = await deleteTrip(t.id);
  toast('旅行已删除，入住保留', { label: '撤销', fn: () => restore(snap) }, 5000);
}

/** long-press menu for a stay card */
export const stayLift = (s: Stay) => (el: HTMLElement) => {
  const view = () => nav(`/stay/${s.id}`);
  openLiftMenu(el, [
    { label: '查看', icon: 'right', onSelect: view },
    { label: '编辑', icon: 'edit', onSelect: () => editStaySheet(s.id) },
    { label: s.tripId ? '换到别的旅行' : '分到旅行', icon: 'layers', onSelect: () => assignTripSheet([s.id]) },
    { label: '删除', icon: 'trash', onSelect: () => void deleteStayWithUndo(s) },
  ], view);
};

/** long-press menu for a trip card */
export const tripLift = (t: Trip) => (el: HTMLElement) => {
  const view = () => nav(`/trip/${t.id}`);
  openLiftMenu(el, [
    { label: '查看', icon: 'right', onSelect: view },
    { label: '编辑', icon: 'edit', onSelect: () => editTripSheet(t) },
    { label: '删除旅行', icon: 'trash', onSelect: async () => {
      if (await confirmDialog({ title: '删除这趟旅行？', message: '下面的入住会保留下来，变成不属于任何旅行。', ok: '删除', danger: true })) await deleteTripWithUndo(t);
    } },
  ], view);
};

function matchQ(s: Stay, q: string): boolean {
  if (!q) return true;
  const h = hotelsS.value[s.hotelId];
  const t = s.tripId ? tripsS.value[s.tripId] : null;
  const b = brandById(h.brand);
  const hay = [h.nameZh, h.nameEn, ...h.aliases, h.cityName, h.state, h.countryName, b?.zh, b?.en, h.brand, t?.name].filter(Boolean).map((x) => norm(x!));
  return hay.some((x) => x.includes(q));
}

function stayPasses(s: Stay, f: Filter): boolean {
  const d = D.value;
  const st = d.status[s.id];
  const h = hotelsS.value[s.hotelId];
  if (!h) return false;
  if (f.special === 'cancelled') { if (st !== 'cancelled') return false; }
  else if (st === 'cancelled') return false;
  if (f.special === 'upcoming' && st !== 'upcoming') return false;
  if (f.year && yearOf(s.checkIn) !== f.year) return false;
  if (f.region && h.region !== f.region) return false;
  if (f.group && h.group !== f.group) return false;
  if (f.kind) {
    const k = d.kind[s.id]?.k;
    if (f.kind === 'new' && k !== 'new' && k !== 'upcomingNew') return false;
    if (f.kind === 'revisit' && k !== 'revisit') return false;
    if (f.kind === 'backfill' && k !== 'backfill') return false;
  }
  return matchQ(s, norm(f.q));
}

type Item = { type: 'trip'; trip: Trip; date: string } | { type: 'stay'; stay: Stay; date: string };

function openFilterSheet(years: number[], regions: Region[], groups: Group[]) {
  openSheet((close) => {
    const f = filterS.value;
    const set = (p: Partial<Filter>) => (filterS.value = { ...filterS.value, ...p });
    return (
      <>
        <SheetHead title="筛选" onClose={() => close()} />
        <div class="sheet-body col gap-24">
          <div class="col gap-8"><div class="field-label">范围</div>
            <Opts options={[{ id: 'all', label: '全部' }, { id: 'upcoming', label: '即将入住' }, { id: 'cancelled', label: '已取消' }]} value={f.special} allowNone={false} onChange={(v) => set({ special: v })} />
          </div>
          <div class="col gap-8"><div class="field-label">年份</div>
            <Opts options={years.map((y) => ({ id: String(y), label: `${y}` }))} value={f.year ? String(f.year) : null} onChange={(v) => set({ year: v ? Number(v) : null })} />
          </div>
          <div class="col gap-8"><div class="field-label">地区</div>
            <Opts options={REGIONS.filter((r) => regions.includes(r.id))} value={f.region} onChange={(v) => set({ region: v })} />
          </div>
          <div class="col gap-8"><div class="field-label">集团</div>
            <Opts options={GROUPS.filter((g) => groups.includes(g.id))} value={f.group} onChange={(v) => set({ group: v })} />
          </div>
          <div class="col gap-8"><div class="field-label">记录类型</div>
            <Opts options={[{ id: 'new', label: '新店' }, { id: 'revisit', label: '回访' }, { id: 'backfill', label: '补档' }]} value={f.kind} onChange={(v) => set({ kind: v })} />
          </div>
        </div>
        <div class="sheet-foot">
          <button class="btn secondary" onClick={() => set({ special: 'all', year: null, region: null, group: null, kind: null })}>重置</button>
          <button class="btn flex1" onClick={() => close()}>看结果</button>
        </div>
      </>
    );
  });
}

export function Timeline() {
  const d = D.value;
  const f = filterS.value;
  const stays = Object.values(staysS.value).filter((s) => hotelsS.value[s.hotelId]);
  const trips = tripsS.value;
  const years = Array.from(new Set(stays.map((s) => yearOf(s.checkIn)))).sort((a, b) => b - a);
  const regions = Array.from(new Set(stays.map((s) => hotelsS.value[s.hotelId].region)));
  const groups = Array.from(new Set(stays.map((s) => hotelsS.value[s.hotelId].group)));
  const set = (p: Partial<Filter>) => (filterS.value = { ...filterS.value, ...p });
  const isAll = f.special === 'all' && !f.year && !f.region && !f.group && !f.kind;

  const passing = stays.filter((s) => stayPasses(s, f));
  const passingIds = new Set(passing.map((s) => s.id));

  // build items: trips (if any of their stays pass) + standalone stays
  const upcomingItems: Item[] = [];
  const byYear = new Map<number, Item[]>();
  const seenTrips = new Set<string>();
  for (const s of passing) {
    const t = s.tripId ? trips[s.tripId] : null;
    if (t) {
      if (seenTrips.has(t.id)) continue;
      seenTrips.add(t.id);
      const info = d.trips[t.id];
      const tripStays = info?.stays ?? [];
      const allUpcoming = tripStays.filter((x) => d.status[x.id] !== 'cancelled').every((x) => d.status[x.id] === 'upcoming');
      const item: Item = { type: 'trip', trip: t, date: info?.start ?? s.checkIn };
      if (allUpcoming && f.special !== 'cancelled') upcomingItems.push(item);
      else {
        const y = info?.year ?? yearOf(s.checkIn);
        if (!byYear.has(y)) byYear.set(y, []);
        byYear.get(y)!.push(item);
      }
    } else {
      const item: Item = { type: 'stay', stay: s, date: s.checkIn };
      if (d.status[s.id] === 'upcoming') upcomingItems.push(item);
      else {
        const y = yearOf(s.checkIn);
        if (!byYear.has(y)) byYear.set(y, []);
        byYear.get(y)!.push(item);
      }
    }
  }
  upcomingItems.sort((a, b) => (a.date < b.date ? -1 : 1));
  const yearKeys = Array.from(byYear.keys()).sort((a, b) => b - a);
  for (const y of yearKeys) byYear.get(y)!.sort((a, b) => (a.date < b.date ? 1 : -1));

  const renderItem = (it: Item) => (
    <div style={{ contentVisibility: 'auto', containIntrinsicSize: '320px' }}>
      <SwipeRow onDelete={() => (it.type === 'trip' ? deleteTripWithUndo(it.trip) : deleteStayWithUndo(it.stay))}>
        {it.type === 'trip' ? <TripCard trip={it.trip} onLongPress={tripLift(it.trip)} /> : <StayCard stay={it.stay} onLongPress={stayLift(it.stay)} />}
      </SwipeRow>
    </div>
  );

  return (
    <div class="page">
      <div class="page-head">
        <LargeTitle title="时间线" />
      </div>
      <div class="sticky-search">
        <div class="row">
          <div class="search">
            <Icon name="search" size={20} style={{ color: 'var(--text2)' }} />
            <input value={f.q} placeholder="搜酒店、城市、品牌" onInput={(e) => set({ q: (e.target as HTMLInputElement).value })} />
            {f.q && <button onClick={() => set({ q: '' })} aria-label="清除" class="center" style={{ width: 32, height: 32 }}><Icon name="x" size={18} /></button>}
          </div>
          <button class="icon-btn" style={{ width: 48, height: 48 }} onClick={() => openFilterSheet(years, regions, groups)} aria-label="筛选">
            <Icon name="filter" />
          </button>
        </div>
      </div>
      <div class="hscroll" style={{ padding: '8px 20px 4px' }}>
        <button class={'chip' + (isAll ? ' on' : '')} onClick={() => set({ special: 'all', year: null, region: null, group: null, kind: null })}>全部</button>
        <button class={'chip' + (f.special === 'upcoming' ? ' on' : '')} onClick={() => set({ special: f.special === 'upcoming' ? 'all' : 'upcoming' })}>即将入住</button>
        {years.map((y) => <button class={'chip' + (f.year === y ? ' on' : '')} onClick={() => set({ year: f.year === y ? null : y })}>{y}</button>)}
        {REGIONS.filter((r) => regions.includes(r.id)).map((r) => <button class={'chip' + (f.region === r.id ? ' on' : '')} onClick={() => set({ region: f.region === r.id ? null : r.id })}>{regionLabel(r.id)}</button>)}
        {GROUPS.filter((g) => groups.includes(g.id)).map((g) => <button class={'chip' + (f.group === g.id ? ' on' : '')} onClick={() => set({ group: f.group === g.id ? null : g.id })}>{groupLabel(g.id)}</button>)}
        {(['new', 'revisit', 'backfill'] as KindF[]).map((k) => (
          <button class={'chip' + (f.kind === k ? ' on' : '')} onClick={() => set({ kind: f.kind === k ? null : k })}>{{ new: '新店', revisit: '回访', backfill: '补档' }[k]}</button>
        ))}
        <button class={'chip' + (f.special === 'cancelled' ? ' on' : '')} onClick={() => set({ special: f.special === 'cancelled' ? 'all' : 'cancelled' })}>已取消</button>
      </div>

      <div class="px">
        {!passing.length && (
          stays.length ? <Empty title="没有符合条件的记录" sub="换个关键词或筛选条件试试" /> :
            <Empty title="还没有记录" sub="点右下角的 ＋ 记下第一家酒店">
              <button class="btn mt-24" onClick={startNewStay}>记录第一家酒店</button>
            </Empty>
        )}
        {upcomingItems.length > 0 && (
          <>
            <div class="section-title"><h3>即将出发</h3><span class="t-cap">{upcomingItems.length}</span></div>
            <div class="col gap-24">{upcomingItems.map(renderItem)}</div>
          </>
        )}
        {yearKeys.map((y) => (
          <>
            <div class="section-title"><h3 class="num">{y}</h3><span class="t-cap">{byYear.get(y)!.length} 条</span></div>
            <div class="col gap-24">{byYear.get(y)!.map(renderItem)}</div>
          </>
        ))}
      </div>
    </div>
  );
}
