// §5.6 入住详情
import { useEffect, useRef, useState } from 'preact/hooks';
import { useScrollLinks } from '../ui/motion';
import { D, displayCover, hotelsS, putStay, setXhsStatus, staysS, todayS, tripsS } from '../data/store';
import { hotelDisplayName, hotelSubName } from '../data/match';
import { nightIndex } from '../data/logic';
import type { ID, Stay } from '../data/types';
import { addDays, diffDays, fmtYMD, localToday, yearOf } from '../lib/dates';
import { KindTag, stayDateText } from '../ui/cards';
import { actionMenu, confirmDialog, Empty, NumInput, openSheet, Opts, Rating, SheetHead, TextInput, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { Ph, PhotoGrid } from '../ui/photo';
import { back, nav } from '../ui/router';
import { addNoteSheet, NotesTimeline } from './notes';
import { ReviewCard } from './ReviewEditor';
import { runCheckoutFlow } from './flows';
import { deleteStayWithUndo } from './Timeline';

const pad = (n: number) => String(n).padStart(2, '0');

export function StayDetail({ id }: { id: ID }) {
  const s = staysS.value[id];
  const d = D.value;
  const today = todayS.value;
  useEffect(() => {
    if (!s) return;
    const st = d.status[s.id];
    if (st === 'done' && !s.flowDone && !s.sample) setTimeout(() => runCheckoutFlow(s.id), 350);
  }, [id]);
  // hero photo scrolls at half speed; the hotel name shrinks away as it reaches the top bar,
  // where it reappears small on frosted glass
  const heroRef = useRef<HTMLDivElement>(null);
  const heroImg = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const barBg = useRef<HTMLDivElement>(null);
  const barTitle = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  useScrollLinks(() => {
    const hero = heroRef.current, bar = barRef.current, name = nameRef.current;
    if (!hero || !bar || !name) return null;
    const H = hero.offsetHeight, barH = bar.offsetHeight;
    const n1 = name.getBoundingClientRect().top + window.scrollY - barH;
    return [
      [heroImg.current, 'parallax', 0, H],
      [barBg.current, 'barIn', H - barH - 90, H - barH - 20],
      [name, 'nameOut', n1 - 36, n1 + 4],
      [barTitle.current, 'barTitleIn', n1 - 16, n1 + 12],
    ];
  }, [id, !!s]);
  if (!s || !hotelsS.value[s.hotelId]) return (
    <div class="page no-nav"><div class="page-head"><button class="icon-btn light" onClick={() => back()}><Icon name="left" /></button></div><Empty title="这条记录不存在" sub="可能已经删除了" /></div>
  );
  const h = hotelsS.value[s.hotelId];
  const st = d.status[s.id];
  const nights = d.nights[s.id] ?? 0;
  const cover = displayCover(s);
  const trip = s.tripId ? tripsS.value[s.tripId] : null;
  const k = d.kind[s.id];
  const conflict = k?.k === 'new' && d.conflict.has(h.id);
  const room = s.finalRoom || s.review.bookedRoom;

  const menu = () =>
    actionMenu(null, [
      { label: '编辑', icon: 'edit', onSelect: () => editStaySheet(s.id) },
      st === 'cancelled'
        ? { label: '恢复这次入住', icon: 'undo', onSelect: () => putStay({ ...s, cancelled: false }) }
        : { label: '取消这次入住', icon: 'x', onSelect: async () => {
            if (await confirmDialog({ title: '取消这次入住？', message: '取消后它会从地图、数字和统计里消失，记录还保留，可以随时恢复。', ok: '取消入住' })) {
              await putStay({ ...s, cancelled: true });
              toast('已标为取消');
            }
          } },
      { label: '删除', icon: 'trash', danger: true, onSelect: async () => { if (await deleteStayWithUndo(s)) back(); } },
    ]);

  return (
    <div class="page no-nav" style={{ paddingBottom: 'calc(100px + var(--sab))' }}>
      <div class="hero" ref={heroRef} style={{ height: '56vh', minHeight: 320 }}>
        <div class="hero-img" ref={heroImg}>
          <Ph id={cover} size="full" text={cover ? '' : hotelDisplayName(h)} textCenter style={{ height: '100%', borderRadius: 0 }}
            onClick={() => cover && nav(`/stay/${s.id}`)} />
        </div>
        <div style={{ position: 'absolute', left: 16, bottom: 44 }}><KindTag stay={s} long glass /></div>
      </div>
      <div class="topbar" ref={barRef}>
        <div class="topbar-bg" ref={barBg} />
        <div class="topbar-title" ref={barTitle}><span>{hotelDisplayName(h)}</span></div>
        <div class="topbar-row">
          <button class="icon-btn glass" onClick={() => back()} aria-label="返回"><Icon name="left" /></button>
          <button class="icon-btn glass" onClick={menu} aria-label="更多"><Icon name="more" /></button>
        </div>
      </div>

      <div class="card" style={{ marginTop: -28, position: 'relative', borderRadius: 28, padding: '24px 20px' }}>
        <button class="col press" style={{ textAlign: 'left', width: '100%' }} onClick={() => nav(`/hotel/${h.id}`)}>
          <div class="row" style={{ gap: 6 }}>
            <span class="t-large flex1" ref={nameRef} style={{ fontSize: 28, transformOrigin: 'left center' }}>{hotelDisplayName(h)}</span>
            <Icon name="right" />
          </div>
          {hotelSubName(h) && <div class="t-cap">{hotelSubName(h)}</div>}
        </button>
        <div class="mt-16 col gap-4">
          <div class="row" style={{ gap: 8 }}><Icon name="pin" size={18} /><span>{[h.cityName, h.state, h.countryName].filter(Boolean).join(' · ')}</span></div>
          <div class="row" style={{ gap: 8 }}><Icon name="calendar" size={18} /><span>{stayDateText(s, nights)}</span></div>
          {room && <div class="row" style={{ gap: 8 }}><Icon name="bed" size={18} /><span>{s.review.bookedRoom && s.finalRoom && s.review.bookedRoom !== s.finalRoom ? `订了 ${s.review.bookedRoom} · 住到 ${s.finalRoom}` : room}</span></div>}
          {trip && (
            <button class="row press" style={{ gap: 8, minHeight: 32 }} onClick={() => nav(`/trip/${trip.id}`)}>
              <span class={'env env-' + trip.color} style={{ width: 18, height: 18, padding: 0, borderRadius: 999 }} /><span>{trip.name}</span>
            </button>
          )}
        </div>
        {conflict && <div class="t-cap mt-8">编号没有按日期排，因为前面的编号已经发布</div>}
        {st === 'upcoming' && <div class="t-cap mt-8">还有 {diffDays(today, s.checkIn)} 天入住{k?.k === 'upcomingNew' ? `，入住后正式成为第${k.n}家` : ''}</div>}
        <div class="row-between mt-16">
          <button class="row press" style={{ minHeight: 44, gap: 8 }} onClick={() => ratingSheet(s.id)}>
            <Icon name="star" size={20} />
            <span class="num" style={{ fontWeight: 600 }}>{s.rating != null ? `总评 ${s.rating}/10` : '打个总评'}</span>
          </button>
          {st === 'active' && <button class="btn small" onClick={() => nav(`/stay/${s.id}/live`)}>入住中 · 第{nightIndex(s, today)}晚</button>}
          {st === 'done' && !s.sample && <button class="btn small secondary" onClick={() => runCheckoutFlow(s.id)}>退房流程</button>}
        </div>
      </div>

      <div class="px mt-24">
        <div class="section-title" style={{ marginTop: 0 }}><h3>照片</h3><span class="t-cap">最多 6 张</span></div>
        <PhotoGrid stayId={s.id} />

        <div class="section-title"><h3>随手记</h3><button class="link-btn" onClick={() => addNoteSheet(s.id)}><Icon name="plus" size={18} />补充</button></div>
        <div class="card card-pad"><NotesTimeline stayId={s.id} /></div>

        <div class="mt-24"><ReviewCard stayId={s.id} /></div>

        <button class="card card-pad row press mt-16" style={{ width: '100%', textAlign: 'left' }} onClick={() => xhsSheet(s.id)}>
          <Icon name="file" />
          <div class="flex1">
            <div style={{ fontWeight: 600 }}>小红书</div>
            <div class="t-cap">{{ none: '未写', draft: '草稿', published: '已发' }[s.xhs.status]}{s.xhs.locked ? ` · 第${s.xhs.lockedNumber}家已锁定` : ''}{s.xhs.status === 'published' && s.xhs.saves != null ? ` · 收藏 ${s.xhs.saves}` : ''}</div>
          </div>
          <Icon name="right" />
        </button>
      </div>

      <div class="sticky-foot">
        <button class="btn block" onClick={() => nav(`/stay/${s.id}/share`)}><Icon name="sparkle" size={20} />生成小红书素材</button>
      </div>
    </div>
  );
}

export function ratingSheet(stayId: ID) {
  openSheet((close) => {
    const s = staysS.value[stayId];
    return (
      <>
        <SheetHead title="总评" onClose={() => close()} />
        <div class="sheet-body"><Rating value={s?.rating ?? null} onChange={async (v) => { await putStay({ ...staysS.value[stayId], rating: v }); close(); }} /></div>
      </>
    );
  });
}

export function xhsSheet(stayId: ID) {
  openSheet((close) => <XhsEdit stayId={stayId} close={close} />, { full: true });
}
function XhsEdit({ stayId, close }: { stayId: ID; close: () => void }) {
  const s = staysS.value[stayId];
  if (!s) return null;
  const k = D.value.kind[stayId];
  const set = (p: Partial<Stay['xhs']>) => putStay({ ...s, xhs: { ...s.xhs, ...p } });
  return (
    <>
      <SheetHead title="小红书" onClose={close} />
      <div class="sheet-body col gap-24">
        <div class="seg">
          {(['none', 'draft', 'published'] as const).map((x) => (
            <button class={s.xhs.status === x ? 'on' : ''} onClick={async () => {
              if (x === 'published' && s.xhs.status !== 'published' && k?.k === 'new' && !s.xhs.locked) {
                const ok = await confirmDialog({ title: '标为已发？', message: `已发之后，第1家到第${k.n}家的编号会锁定，以后补录更早的酒店也不会再变。` , ok: '标为已发' });
                if (!ok) return;
              }
              await setXhsStatus(stayId, x);
            }}>{{ none: '未写', draft: '草稿', published: '已发' }[x]}</button>
          ))}
        </div>
        {s.xhs.locked && <div class="row t-cap" style={{ gap: 6 }}><Icon name="lock" size={16} />第{s.xhs.lockedNumber}家的编号已锁定</div>}
        {s.xhs.status === 'published' && (
          <>
            <label class="field"><span class="field-label">发布日期</span>
              <input class="input" type="date" value={s.xhs.publishedDate ?? ''} onInput={(e) => set({ publishedDate: (e.target as HTMLInputElement).value || null })} />
            </label>
            <label class="field"><span class="field-label">链接</span><TextInput value={s.xhs.url} onInput={(v) => set({ url: v })} placeholder="粘贴笔记链接" /></label>
            <div class="row gap-8">
              <label class="field flex1"><span class="field-label">点赞</span><NumInput value={s.xhs.likes} decimals={false} onChange={(v) => set({ likes: v })} /></label>
              <label class="field flex1"><span class="field-label">收藏</span><NumInput value={s.xhs.saves} decimals={false} onChange={(v) => set({ saves: v })} /></label>
              <label class="field flex1"><span class="field-label">评论</span><NumInput value={s.xhs.comments} decimals={false} onChange={(v) => set({ comments: v })} /></label>
            </div>
          </>
        )}
        <button class="btn secondary" onClick={() => { close(); nav(`/stay/${stayId}/share?tab=note`); }}>打开笔记草稿</button>
      </div>
    </>
  );
}

export function editStaySheet(stayId: ID) {
  openSheet((close) => <StayEdit stayId={stayId} close={close} />, { full: true });
}
function StayEdit({ stayId, close }: { stayId: ID; close: () => void }) {
  const s0 = staysS.value[stayId];
  const today = localToday();
  const [s, setS] = useState<Stay>(s0);
  const [year, setYear] = useState(yearOf(s0.checkIn));
  const [month, setMonth] = useState(Number(s0.checkIn.slice(5, 7)));
  const approxIn = `${year}-${pad(month)}-01`;
  const valid = s.approx
    ? !!s.approxNights && s.approxNights > 0 && (s.entry !== 'backfill' || approxIn.slice(0, 7) <= today.slice(0, 7))
    : !!s.checkIn && !!s.checkOut && s.checkOut > s.checkIn && (s.entry !== 'backfill' || s.checkOut <= today);
  const save = async () => {
    const next = s.approx ? { ...s, checkIn: approxIn, checkOut: addDays(approxIn, s.approxNights || 1) } : { ...s, approxNights: null };
    await putStay(next);
    close();
    toast('已保存');
  };
  return (
    <>
      <SheetHead title="编辑入住" onClose={close} />
      <div class="sheet-body col gap-24">
        <div class="field"><span class="field-label">录入方式</span>
          <Opts options={[{ id: 'live', label: '实时' }, { id: 'backfill', label: '补档' }]} value={s.entry} allowNone={false} onChange={(v) => setS({ ...s, entry: v, approx: v === 'live' ? false : s.approx })} />
        </div>
        {s.entry === 'backfill' && (
          <div class="row-between"><span>日期是大概的</span>
            <Opts options={[{ id: 'no', label: '准确' }, { id: 'yes', label: '大概' }]} value={s.approx ? 'yes' : 'no'} allowNone={false} onChange={(v) => setS({ ...s, approx: v === 'yes', approxNights: v === 'yes' ? s.approxNights ?? Math.max(1, diffDays(s.checkIn, s.checkOut)) : null })} />
          </div>
        )}
        {s.approx ? (
          <div class="row gap-8">
            <div class="flex1"><NumInput value={year} decimals={false} onChange={(v) => setYear(v ?? year)} /></div>
            <select class="select flex1" value={month} onChange={(e) => setMonth(Number((e.target as HTMLSelectElement).value))}>
              {Array.from({ length: 12 }, (_, i) => <option value={i + 1}>{i + 1}月</option>)}
            </select>
            <div class="flex1"><NumInput value={s.approxNights} decimals={false} onChange={(v) => setS({ ...s, approxNights: v })} placeholder="晚数" /></div>
          </div>
        ) : (
          <div class="col gap-12">
            <label class="field"><span class="field-label">入住</span><input class="input" type="date" value={s.checkIn} onInput={(e) => setS({ ...s, checkIn: (e.target as HTMLInputElement).value })} /></label>
            <label class="field"><span class="field-label">退房</span><input class="input" type="date" value={s.checkOut} onInput={(e) => setS({ ...s, checkOut: (e.target as HTMLInputElement).value })} /></label>
            {!valid && <div class="t-cap">{s.checkOut <= s.checkIn ? '退房日期必须晚于入住日期' : '补档的日期不能晚于今天'}</div>}
            {valid && s.checkedOut && s.checkOut >= today && (
              <button class="btn secondary small" onClick={() => setS({ ...s, checkedOut: false })}>撤销「已办理退房」</button>
            )}
          </div>
        )}
        <label class="field"><span class="field-label">订的房型</span><TextInput value={s.review.bookedRoom} onInput={(v) => setS({ ...s, review: { ...s.review, bookedRoom: v } })} /></label>
        <label class="field"><span class="field-label">最终房型</span><TextInput value={s.finalRoom} onInput={(v) => setS({ ...s, finalRoom: v })} /></label>
        <div class="field"><span class="field-label">所属旅行</span>
          <select class="select" value={s.tripId ?? ''} onChange={(e) => setS({ ...s, tripId: (e.target as HTMLSelectElement).value || null })}>
            <option value="">不属于任何旅行</option>
            {Object.values(tripsS.value).map((t) => <option value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div class="t-cap">记录于 {fmtYMD(s0.createdAt.slice(0, 10))}</div>
      </div>
      <div class="sheet-foot"><button class="btn block" disabled={!valid} onClick={save}>保存</button></div>
    </>
  );
}
