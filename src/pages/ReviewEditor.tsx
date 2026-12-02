// §3.6 升级与测评 —— 折叠卡片 + 每组一屏的编辑器
import { useState } from 'preact/hooks';
import {
  APP_AVAIL, ATTEMPTS, CHANNELS, CURRENCIES, CUR_NAME, OUTLETS, PAYMENTS, RATE_TYPES, REASONS, RESULTS, RETURN_AGAIN, SOUNDPROOF,
  STATUS_OPTIONS, SUITABLE, TIMINGS, optLabel, resultLabel, statusFull,
} from '../data/constants';
import { D, hotelsS, putStay, settingsS, staysS, withResult } from '../data/store';
import { benefitsUSD, fmtDisplay, nightCost, upgradeSavingsUSD } from '../data/money';
import type { Currency, ID, Review, Stay } from '../data/types';
import { NumInput, Opts, SheetHead, TextInput, Toggle, openSheet } from '../ui/components';
import { Icon, UpgradeGlyph } from '../ui/icons';
import { fmtNum, sqftToSqm, sqmToSqft } from '../lib/util';
import { relTime } from '../lib/dates';

export function reviewSummary(s: Stay): string {
  const r = s.review;
  if (!r.result) return '还没填，点开记录升级过程和体验';
  const parts = [resultLabel(r.result)];
  if (r.reason && r.result !== 'none') parts.push(optLabel(REASONS, r.reason));
  return parts.join(' · ');
}

const GROUPS_UI = [
  { id: 'booking', title: '会员与预订' },
  { id: 'attempts', title: '升级尝试' },
  { id: 'actual', title: '实际入住' },
  { id: 'result', title: '升级结果' },
  { id: 'benefits', title: '权益兑现' },
  { id: 'exp', title: '体验' },
] as const;

export function ReviewCard({ stayId }: { stayId: ID }) {
  const s = staysS.value[stayId];
  const [open, setOpen] = useState(false);
  if (!s) return null;
  const h = hotelsS.value[s.hotelId];
  const settings = settingsS.value;
  const nights = D.value.nights[s.id] ?? 0;
  const cost = nightCost(s, h, settings, nights);
  const saved = upgradeSavingsUSD(s, nights);
  const ben = benefitsUSD(s, h, settings, nights);
  return (
    <div class="card card-pad">
      <button class="collapse-head" onClick={() => setOpen(!open)}>
        <span class="icon-btn light" style={{ width: 40, height: 40 }}><UpgradeGlyph q={s.quickUpgrade} size={18} />{!s.quickUpgrade && <Icon name="up" size={18} />}</span>
        <div class="flex1">
          <div style={{ fontWeight: 600 }}>升级与测评</div>
          <div class="t-cap ellipsis">{reviewSummary(s)}</div>
        </div>
        <Icon name="down" class={'chev' + (open ? ' open' : '')} />
      </button>
      {open && (
        <div class="mt-8">
          {GROUPS_UI.map((g, i) => (
            <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => openReviewEditor(stayId, i)}>
              <div class="flex1">
                <div>{g.title}</div>
                <div class="t-cap ellipsis">{groupSummary(s, g.id)}</div>
              </div>
              <Icon name="right" />
            </button>
          ))}
          <div class="row mt-16" style={{ gap: 8, flexWrap: 'wrap' }}>
            {cost?.usdPerNight != null && <span class="chip sm static">每晚 {fmtDisplay(cost.usdPerNight, settings)}</span>}
            {saved != null && saved > 0 && <span class="chip sm static">升级省 {fmtDisplay(saved, settings)}</span>}
            {ben > 0 && <span class="chip sm static">权益 {fmtDisplay(ben, settings)}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function groupSummary(s: Stay, g: string): string {
  const r = s.review;
  switch (g) {
    case 'booking':
      return [statusFull(r.memberStatus), optLabel(CHANNELS, r.channel), optLabel(PAYMENTS, r.payment), r.bookedRoom].filter(Boolean).join(' · ') || '未填';
    case 'attempts':
      return [r.attempts.map((a) => optLabel(ATTEMPTS, a)).join('、'), r.email.sent ? `邮件${r.email.template ?? ''}` : '', optLabel(APP_AVAIL, r.appAvailability)].filter(Boolean).join(' · ') || '未填';
    case 'actual':
      return [s.finalRoom, r.areaSqm ? `${r.areaSqm}㎡` : '', r.view].filter(Boolean).join(' · ') || '未填';
    case 'result':
      return [resultLabel(r.result), optLabel(TIMINGS, r.timing), optLabel(REASONS, r.reason)].filter(Boolean).join(' · ') || '未填';
    case 'benefits': {
      const n = Object.values(r.benefits).filter(Boolean).length;
      return n ? `兑现 ${n} 项` + (r.lateCheckoutGot ? ` · 延迟到 ${r.lateCheckoutGot}` : '') : '未填';
    }
    case 'exp':
      return [r.pros.filter(Boolean).length ? `${r.pros.filter(Boolean).length} 个优点` : '', r.cons.filter(Boolean).length ? `${r.cons.filter(Boolean).length} 个槽点` : '', optLabel(RETURN_AGAIN, r.returnAgain) ? `再住：${optLabel(RETURN_AGAIN, r.returnAgain)}` : ''].filter(Boolean).join(' · ') || '未填';
  }
  return '';
}

export function openReviewEditor(stayId: ID, start = 0) {
  openSheet((close) => <ReviewEditor stayId={stayId} start={start} close={close} />, { full: true });
}

function CurSelect({ value, onChange }: { value: Currency; onChange: (c: Currency) => void }) {
  return (
    <select class="select" style={{ width: 120, flex: '0 0 auto' }} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value as Currency)}>
      {CURRENCIES.map((c) => <option value={c}>{c} {CUR_NAME[c]}</option>)}
    </select>
  );
}

function Sec({ title, children }: { title: string; children: any }) {
  return (
    <div class="col gap-8">
      <div class="field-label">{title}</div>
      {children}
    </div>
  );
}

function ReviewEditor({ stayId, start, close }: { stayId: ID; start: number; close: () => void }) {
  const [i, setI] = useState(start);
  const s = staysS.value[stayId];
  const [sqft, setSqft] = useState<number | null>(s?.review.areaSqm ? Math.round(sqmToSqft(s.review.areaSqm)) : null);
  if (!s) return null;
  const h = hotelsS.value[s.hotelId];
  const settings = settingsS.value;
  const r = s.review;
  const set = (p: Partial<Review>) => putStay({ ...s, review: { ...s.review, ...p } });
  const g = GROUPS_UI[i].id;
  const statusOpts = (STATUS_OPTIONS[h.group] ?? STATUS_OPTIONS.other).map((o) => ({ id: o.key, label: o.full }));
  if (!statusOpts.find((o) => o.id === r.memberStatus)) statusOpts.push({ id: r.memberStatus, label: statusFull(r.memberStatus) });
  const benefitList = h.group === 'hyatt' ? settings.benefits.hyatt : h.group === 'hilton' ? settings.benefits.hilton : [];

  return (
    <>
      <div class="sheet-head">
        <button class="icon-btn light" onClick={close} aria-label="关闭"><Icon name="x" /></button>
        <div class="flex1 center t-cap num">{i + 1} / {GROUPS_UI.length}</div>
        <span style={{ width: 44 }} />
      </div>
      <div class="hscroll" style={{ padding: '0 20px 8px' }}>
        {GROUPS_UI.map((x, k) => <button class={'chip sm' + (k === i ? ' on' : '')} onClick={() => setI(k)}>{x.title}</button>)}
      </div>
      <div class="sheet-body col gap-24" key={g} style={{ animation: 'fadeIn 200ms' }}>
        <div class="t-large">{GROUPS_UI[i].title}</div>

        {g === 'booking' && (
          <>
            <Sec title="会员身份（当时）"><Opts options={statusOpts} value={r.memberStatus} allowNone={false} onChange={(v) => set({ memberStatus: v })} /></Sec>
            <Sec title="预订渠道"><Opts options={CHANNELS} value={r.channel} onChange={(v) => set({ channel: v })} /></Sec>
            <Sec title="订的房型"><TextInput value={r.bookedRoom} onInput={(v) => set({ bookedRoom: v })} placeholder="例如：King Room" /></Sec>
            <Sec title="房价类型"><Opts options={RATE_TYPES} value={r.rateType} onChange={(v) => set({ rateType: v })} /></Sec>
            <Sec title="支付方式"><Opts options={PAYMENTS} value={r.payment} onChange={(v) => set({ payment: v })} /></Sec>
            {(r.payment === 'cash' || r.payment === 'pointsCash') && (
              <Sec title="现金总价（整次入住）">
                <div class="row gap-8"><div class="flex1"><NumInput value={r.cashTotal} onChange={(v) => set({ cashTotal: v })} placeholder="总价" /></div><CurSelect value={r.currency} onChange={(c) => set({ currency: c })} /></div>
              </Sec>
            )}
            {(r.payment === 'points' || r.payment === 'pointsCash') && (
              <Sec title="积分数（整次入住）"><NumInput value={r.points} decimals={false} onChange={(v) => set({ points: v })} placeholder="积分" /></Sec>
            )}
            <Sec title={r.payment === 'collab' ? '门市价（原房型每晚标价）' : '原房型每晚标价'}>
              <div class="row gap-8"><div class="flex1"><NumInput value={r.origRate} onChange={(v) => set({ origRate: v })} placeholder="每晚标价" /></div><CurSelect value={r.origRateCurrency} onChange={(c) => set({ origRateCurrency: c })} /></div>
            </Sec>
            <div class="t-cap">汇率快照：{r.currency} 1 = ${fmtNum(r.fx[r.currency]?.usd ?? 0, 6)} = ¥{fmtNum(r.fx[r.currency]?.cny ?? 0, 6)}（{relTime(r.fxAt)}记下）。改设置里的汇率不影响这条记录。</div>
          </>
        )}

        {g === 'attempts' && (
          <>
            <Sec title="做了什么（多选）"><Opts options={ATTEMPTS} value={r.attempts} multi onChange={(v) => set({ attempts: v })} /></Sec>
            <div class="card" style={{ background: 'var(--bg)', padding: 16 }}>
              <div class="row-between"><span>发了升级邮件</span><Toggle checked={r.email.sent} onChange={(v) => set({ email: { ...r.email, sent: v } })} /></div>
              {r.email.sent && (
                <div class="col gap-16 mt-16">
                  <Sec title="发送日期"><input class="input" type="date" value={r.email.sentDate ?? ''} onInput={(e) => set({ email: { ...r.email, sentDate: (e.target as HTMLInputElement).value || null } })} /></Sec>
                  <Sec title="模板版本"><Opts options={[{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }, { id: 'C', label: 'C' }]} value={r.email.template} onChange={(v) => set({ email: { ...r.email, template: v } })} /></Sec>
                  <div class="row-between"><span>酒店回复了</span><Toggle checked={r.email.replied} onChange={(v) => set({ email: { ...r.email, replied: v } })} /></div>
                  {r.email.replied && <Sec title="回复摘要"><textarea class="textarea" rows={3} value={r.email.replySummary} onInput={(e) => set({ email: { ...r.email, replySummary: (e.target as HTMLTextAreaElement).value } })} /></Sec>}
                </div>
              )}
            </div>
            <Sec title="入住前 App 里的房态"><Opts options={APP_AVAIL} value={r.appAvailability} onChange={(v) => set({ appAvailability: v })} /></Sec>
          </>
        )}

        {g === 'actual' && (
          <>
            <Sec title="最终房型"><TextInput value={s.finalRoom} onInput={(v) => putStay({ ...s, finalRoom: v })} placeholder={r.bookedRoom || '实际住的房型'} /></Sec>
            <Sec title="面积">
              <div class="row gap-8">
                <div class="flex1"><NumInput value={r.areaSqm} onChange={(v) => { set({ areaSqm: v }); setSqft(v == null ? null : Math.round(sqmToSqft(v))); }} placeholder="平方米" /></div>
                <span class="t-cap">㎡</span>
                <div class="flex1"><NumInput value={sqft} onChange={(v) => { setSqft(v); set({ areaSqm: v == null ? null : Math.round(sqftToSqm(v) * 10) / 10 }); }} placeholder="平方英尺" /></div>
                <span class="t-cap">ft²</span>
              </div>
            </Sec>
            <Sec title="景观"><TextInput value={r.view} onInput={(v) => set({ view: v })} placeholder="例如：江景 / 城景 / 海景" /></Sec>
            <Sec title="升级房型每晚标价">
              <div class="row gap-8"><div class="flex1"><NumInput value={r.upgradedRate} onChange={(v) => set({ upgradedRate: v })} placeholder="每晚标价" /></div><CurSelect value={r.upgradedRateCurrency} onChange={(c) => set({ upgradedRateCurrency: c })} /></div>
            </Sec>
          </>
        )}

        {g === 'result' && (
          <>
            <Sec title="升级结果"><Opts options={RESULTS} value={r.result} onChange={(v) => putStay(withResult(s, v))} /></Sec>
            <Sec title="升级时机"><Opts options={TIMINGS} value={r.timing} onChange={(v) => set({ timing: v })} /></Sec>
            <Sec title="升级原因"><Opts options={REASONS} value={r.reason} onChange={(v) => set({ reason: v })} /></Sec>
          </>
        )}

        {g === 'benefits' && (
          <>
            {benefitList.length ? (
              <div class="col">
                {benefitList.map((b) => {
                  const on = !!r.benefits[b.id];
                  return (
                    <button class={'check-item' + (on ? ' on' : '')} onClick={() => set({ benefits: { ...r.benefits, [b.id]: !on } })}>
                      <span class="check-box">{on && <Icon name="check" size={16} stroke={2} />}</span>
                      <div class="flex1"><div class="check-label" style={{ textDecoration: 'none' }}>{b.name}</div><div class="t-cap">估值 ${b.value}{b.kind === 'breakfast' ? '/人/晚' : ''}</div></div>
                    </button>
                  );
                })}
              </div>
            ) : <div class="t-cap">这家酒店不是凯悦或希尔顿，没有权益模板。可以在设置里维护凯悦和希尔顿的权益清单。</div>}
            <Sec title="早餐人数"><NumInput value={r.breakfastPeople} decimals={false} onChange={(v) => set({ breakfastPeople: v })} placeholder="几个人" /></Sec>
            <div class="row gap-8">
              <div class="flex1"><Sec title="延迟退房申请到"><input class="input" type="time" value={r.lateCheckoutAsked} onInput={(e) => set({ lateCheckoutAsked: (e.target as HTMLInputElement).value })} /></Sec></div>
              <div class="flex1"><Sec title="实际确认到"><input class="input" type="time" value={r.lateCheckoutGot} onInput={(e) => set({ lateCheckoutGot: (e.target as HTMLInputElement).value })} /></Sec></div>
            </div>
          </>
        )}

        {g === 'exp' && (
          <>
            <Sec title="3 个优点">{[0, 1, 2].map((k) => <TextInput value={r.pros[k] ?? ''} onInput={(v) => { const a = [...r.pros]; a[k] = v; set({ pros: a }); }} placeholder={`优点 ${k + 1}`} />)}</Sec>
            <Sec title="3 个槽点">{[0, 1, 2].map((k) => <TextInput value={r.cons[k] ?? ''} onInput={(v) => { const a = [...r.cons]; a[k] = v; set({ cons: a }); }} placeholder={`槽点 ${k + 1}`} />)}</Sec>
            <Sec title="适合谁（多选）"><Opts options={SUITABLE} value={r.suitableFor} multi onChange={(v) => set({ suitableFor: v })} /></Sec>
            <Sec title="书桌"><Opts options={[{ id: 'yes', label: '有' }, { id: 'no', label: '没有' }]} value={r.desk == null ? null : r.desk ? 'yes' : 'no'} onChange={(v) => set({ desk: v == null ? null : v === 'yes' })} /></Sec>
            <Sec title="插座"><Opts options={OUTLETS} value={r.outlets} onChange={(v) => set({ outlets: v })} /></Sec>
            <Sec title="网速（Mbps）"><NumInput value={r.wifiMbps} onChange={(v) => set({ wifiMbps: v })} placeholder="测速结果" /></Sec>
            <Sec title="隔音"><Opts options={SOUNDPROOF} value={r.soundproof} onChange={(v) => set({ soundproof: v })} /></Sec>
            <Sec title="离机场多少分钟"><NumInput value={r.airportMin} decimals={false} onChange={(v) => set({ airportMin: v })} placeholder="分钟" /></Sec>
            <Sec title="Uber 预估价"><TextInput value={r.uberEstimate} onInput={(v) => set({ uberEstimate: v })} placeholder="例如：$45" /></Sec>
            <Sec title="会不会再住"><Opts options={RETURN_AGAIN} value={r.returnAgain} onChange={(v) => set({ returnAgain: v })} /></Sec>
          </>
        )}
      </div>
      <div class="sheet-foot">
        <button class="btn secondary" disabled={i === 0} onClick={() => setI(i - 1)}>上一组</button>
        {i < GROUPS_UI.length - 1 ? <button class="btn flex1" onClick={() => setI(i + 1)}>下一组</button> : <button class="btn flex1" onClick={close}>完成</button>}
      </div>
    </>
  );
}
