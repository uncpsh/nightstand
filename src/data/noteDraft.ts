// §5.11 小红书笔记草稿
import { brandById } from './brands';
import {
  APP_AVAIL, ATTEMPTS, CHANNELS, RATE_TYPES, REASONS, RETURN_AGAIN, SUITABLE, TIMINGS, groupLabel, optLabel, resultLabel, statusFull,
} from './constants';
import type { StayKind } from './logic';
import { benefitsUSD, cardAmountText, fmtCur, fmtDisplay, nightCost, upgradeSavingsUSD } from './money';
import type { Hotel, Note, Settings, Stay } from './types';
import { hotelDisplayName } from './match';
import { fmtRange, fmtYM } from '../lib/dates';
import { sqmToSqft } from '../lib/util';

export function draftTitle(s: Stay, h: Hotel, kind: StayKind | undefined): string {
  const name = hotelDisplayName(h);
  const A = s.review.bookedRoom.trim(), B = s.finalRoom.trim();
  let rooms = '';
  if (A && B) rooms = `订${A}住到${B}`;
  else if (A) rooms = `订${A}`;
  else if (B) rooms = `住${B}`;
  const parts: string[] = [];
  if (kind?.k === 'new') parts.push(`第${kind.n}家`);
  else if (kind?.k === 'revisit') parts.push('回访');
  parts.push(`${h.cityName}·${name}`);
  if (rooms) parts.push(rooms);
  return parts.join('｜');
}

export function hashtags(s: Stay, h: Hotel): string[] {
  const tags: string[] = [];
  if (h.cityName) tags.push(`${h.cityName}酒店`);
  const b = brandById(h.brand);
  if (b) tags.push(b.zh);
  else if (h.brand) tags.push(h.brand);
  if (h.group === 'hyatt') tags.push('凯悦');
  else if (h.group === 'hilton') tags.push('希尔顿');
  else if (h.group !== 'independent' && h.group !== 'other') tags.push(groupLabel(h.group));
  if (s.review.memberStatus === 'hyatt_globalist') tags.push('环球客');
  if (s.review.memberStatus === 'hilton_gold') tags.push('希尔顿金卡');
  tags.push('酒店升级', '留学生', '05后挑战住100个酒店');
  if (tags.length < 5) tags.push('酒店测评');
  if (tags.length < 5 && h.nameZh) tags.push(h.nameZh);
  return Array.from(new Set(tags.map((t) => t.replace(/\s+/g, '')))).slice(0, 8);
}

export function generateDraft(s: Stay, h: Hotel, kind: StayKind | undefined, notes: Note[], settings: Settings, nights: number): string {
  const r = s.review;
  const out: string[] = [];
  const sec = (title: string, lines: string[]) => {
    const body = lines.map((x) => x.trim()).filter(Boolean);
    if (!body.length) return;
    out.push(`【${title}】`);
    out.push(...body);
    out.push('');
  };
  const tagged = (tag: Note['tags'][number]) => notes.filter((n) => n.tags.includes(tag)).map((n) => n.text);
  const staffOnly = notes.filter((n) => n.tags.includes('staff') && !n.tags.includes('upgrade') && !n.tags.includes('pro')).map((n) => n.text);

  out.push(draftTitle(s, h, kind));
  out.push('');
  if (r.payment === 'collab') { out.push('【合作说明】这次入住是酒店合作邀请，下面写的都是真实入住体验。'); out.push(''); }

  const dates = s.approx ? `${fmtYM(s.checkIn)} · ${nights}晚` : `${fmtRange(s.checkIn, s.checkOut)} · ${nights}晚`;
  sec('订了什么', [
    r.bookedRoom ? `房型：${r.bookedRoom}` : '',
    `日期：${dates}`,
    [optLabel(CHANNELS, r.channel), optLabel(RATE_TYPES, r.rateType)].filter(Boolean).length ? `渠道：${[optLabel(CHANNELS, r.channel), optLabel(RATE_TYPES, r.rateType)].filter(Boolean).join(' · ')}` : '',
    r.memberStatus && r.memberStatus !== 'none' ? `会员身份：${statusFull(r.memberStatus)}` : '',
  ]);

  const amt = cardAmountText(s, h, settings, nights, true);
  const cost = nightCost(s, h, settings, nights);
  sec('花了多少', [
    amt ? `${amt}` : '',
    r.payment === 'cash' && r.cashTotal != null && nights > 1 ? `总价 ${fmtCur(r.cashTotal, r.currency)}` : '',
    r.points != null && nights > 1 ? `共 ${r.points.toLocaleString('en-US')} 分` : '',
    cost?.usdPerNight != null && r.payment !== 'cash' ? `折合每晚约 ${fmtDisplay(cost.usdPerNight, settings)}` : '',
  ]);

  sec('升级过程', [
    r.attempts.length ? `做了什么：${r.attempts.map((a) => optLabel(ATTEMPTS, a)).join('、')}` : '',
    r.email.sent ? `提前发了升级邮件${r.email.template ? `（模板${r.email.template}）` : ''}${r.email.replied ? `，酒店回复：${r.email.replySummary || '有回复'}` : '，没收到回复'}` : '',
    r.appAvailability ? `入住前 App 房态：${optLabel(APP_AVAIL, r.appAvailability)}` : '',
    r.timing ? `升级时机：${optLabel(TIMINGS, r.timing)}` : '',
    ...tagged('upgrade'),
  ]);

  const area = r.areaSqm ? `${r.areaSqm}㎡（约${Math.round(sqmToSqft(r.areaSqm))}平方英尺）` : '';
  sec('住到什么', [
    s.finalRoom ? `房型：${s.finalRoom}` : '',
    area ? `面积：${area}` : '',
    r.view ? `景观：${r.view}` : '',
    r.result ? `结果：${resultLabel(r.result)}${r.reason && r.result !== 'none' ? `（${optLabel(REASONS, r.reason)}）` : ''}` : '',
  ]);

  const list = h.group === 'hyatt' ? settings.benefits.hyatt : h.group === 'hilton' ? settings.benefits.hilton : [];
  sec('权益兑现', [
    ...list.filter((b) => r.benefits[b.id]).map((b) => `${b.name}${b.kind === 'breakfast' && r.breakfastPeople ? `（${r.breakfastPeople}人）` : ''}`),
    r.lateCheckoutAsked || r.lateCheckoutGot ? `延迟退房：申请到 ${r.lateCheckoutAsked || '—'}，实际确认到 ${r.lateCheckoutGot || '—'}` : '',
    ...tagged('breakfast'),
  ]);

  sec('优点', [...r.pros.filter(Boolean).map((x, i) => `${i + 1}. ${x}`), ...tagged('pro'), ...staffOnly]);
  sec('槽点', [...r.cons.filter(Boolean).map((x, i) => `${i + 1}. ${x}`), ...tagged('con')]);
  sec('适合谁', [r.suitableFor.map((x) => optLabel(SUITABLE, x)).join('、')]);

  const saved = upgradeSavingsUSD(s, nights);
  const ben = benefitsUSD(s, h, settings, nights);
  sec('值不值', [
    s.rating != null ? `总评：${s.rating}/10` : '',
    saved ? `升级大概省了 ${fmtDisplay(saved, settings)}` : '',
    ben ? `权益价值大概 ${fmtDisplay(ben, settings)}` : '',
    r.returnAgain ? `会不会再住：${optLabel(RETURN_AGAIN, r.returnAgain)}` : '',
  ]);

  out.push(hashtags(s, h).map((t) => `#${t}`).join(' '));
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
