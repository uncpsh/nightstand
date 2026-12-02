import { DATA_VERSION } from './constants';
import type { Currency, FxTable, Group, Review, Settings, Stay, Xhs } from './types';
import { nowISO } from '../lib/dates';

// Approximate rates, pre-filled for convenience; the user edits them in 设置 (no network updates in this version).
export const DEFAULT_FX: FxTable = {
  USD: { usd: 1, cny: 7.1 },
  CNY: { usd: 0.1408, cny: 1 },
  JPY: { usd: 0.0067, cny: 0.0476 },
  KRW: { usd: 0.00072, cny: 0.0051 },
  HKD: { usd: 0.1282, cny: 0.91 },
  TWD: { usd: 0.0316, cny: 0.224 },
  SGD: { usd: 0.775, cny: 5.5 },
  THB: { usd: 0.0301, cny: 0.214 },
  MYR: { usd: 0.237, cny: 1.68 },
  VND: { usd: 0.0000385, cny: 0.000273 },
  EUR: { usd: 1.16, cny: 8.24 },
};

export function defaultSettings(): Settings {
  return {
    id: 'main',
    accountName: '',
    status: {
      hyatt: 'hyatt_globalist',
      hilton: 'hilton_gold',
      marriott: 'none',
      ihg: 'none',
      accor: 'none',
      independent: 'none',
      other: 'none',
    },
    fx: structuredClone(DEFAULT_FX),
    pointValue: { hyatt: 1.7, hilton: 0.5 },
    benefits: {
      hyatt: [
        { id: 'hy-bf', name: '免费早餐', value: 25, kind: 'breakfast' },
        { id: 'hy-late', name: '延迟退房到 16:00', value: 40 },
        { id: 'hy-club', name: '行政酒廊', value: 40 },
        { id: 'hy-resort', name: '免度假村费（积分房）', value: 35 },
        { id: 'hy-park', name: '免停车费（积分房）', value: 30 },
      ],
      hilton: [
        { id: 'hl-bf', name: '免费早餐或餐饮额度', value: 18, kind: 'breakfast' },
        { id: 'hl-late', name: '延迟退房', value: 25 },
        { id: 'hl-bonus', name: '积分加成 80%', value: 8 },
        { id: 'hl-water', name: '免费瓶装水', value: 3 },
      ],
    },
    showPointsValueOnCard: true,
    backfillCountsForNumber: true,
    statsIncludeBackfill: false,
    statsIncludeCollab: false,
    lastBackupAt: null,
    dataVersion: DATA_VERSION,
    displayCurrency: 'USD',
    holidaysCustom: [],
    holidaysBuiltinOff: [],
    checklistCustom: [],
    ui: {
      onboarded: false,
      onboardedAt: null,
      notePrivacyShown: false,
      backupSnoozeUntil: null,
      lastChangeAt: null,
      sampleSeeded: false,
    },
  };
}

export function emptyReview(settings: Settings, group: Group, currency: Currency = 'USD'): Review {
  return {
    memberStatus: settings.status[group] ?? 'none',
    channel: null,
    bookedRoom: '',
    rateType: null,
    payment: null,
    cashTotal: null,
    currency,
    points: null,
    origRate: null,
    origRateCurrency: currency,
    fx: structuredClone(settings.fx),
    fxAt: nowISO(),
    attempts: [],
    email: { sent: false, sentDate: null, template: null, replied: false, replySummary: '' },
    appAvailability: null,
    areaSqm: null,
    view: '',
    upgradedRate: null,
    upgradedRateCurrency: currency,
    result: null,
    timing: null,
    reason: null,
    benefits: {},
    breakfastPeople: null,
    lateCheckoutAsked: '',
    lateCheckoutGot: '',
    pros: ['', '', ''],
    cons: ['', '', ''],
    suitableFor: [],
    desk: null,
    outlets: null,
    wifiMbps: null,
    soundproof: null,
    airportMin: null,
    uberEstimate: '',
    returnAgain: null,
  };
}

export function emptyXhs(): Xhs {
  return { status: 'none', publishedDate: null, url: '', likes: null, saves: null, comments: null, draft: '', locked: false, lockedNumber: null };
}

/** Fill any missing fields (used for imports and future migrations) */
export function normalizeStay(s: Partial<Stay>, settings: Settings): Stay {
  const base = emptyReview(settings, 'other');
  const review = { ...base, ...(s.review || {}) } as Review;
  review.email = { ...base.email, ...(s.review?.email || {}) };
  review.fx = { ...base.fx, ...(s.review?.fx || {}) };
  return {
    id: s.id!,
    hotelId: s.hotelId!,
    tripId: s.tripId ?? null,
    checkIn: s.checkIn!,
    checkOut: s.checkOut!,
    approx: !!s.approx,
    approxNights: s.approxNights ?? null,
    entry: s.entry ?? 'live',
    cancelled: !!s.cancelled,
    checkedOut: !!s.checkedOut,
    sample: !!s.sample,
    finalRoom: s.finalRoom ?? '',
    rating: s.rating ?? null,
    coverPhotoId: s.coverPhotoId ?? null,
    createdAt: s.createdAt ?? nowISO(),
    updatedAt: s.updatedAt ?? s.createdAt ?? nowISO(),
    checklist: s.checklist ?? {},
    customChecklist: s.customChecklist ?? [],
    quickUpgrade: s.quickUpgrade ?? null,
    review,
    xhs: { ...emptyXhs(), ...(s.xhs || {}) },
    flowDone: s.flowDone ?? true,
  };
}

export function normalizeSettings(s: Partial<Settings> | undefined): Settings {
  const d = defaultSettings();
  if (!s) return d;
  return {
    ...d,
    ...s,
    id: 'main',
    status: { ...d.status, ...(s.status || {}) },
    fx: { ...d.fx, ...(s.fx || {}) },
    pointValue: { ...d.pointValue, ...(s.pointValue || {}) },
    benefits: { ...d.benefits, ...(s.benefits || {}) },
    ui: { ...d.ui, ...(s.ui || {}) },
    holidaysCustom: s.holidaysCustom ?? [],
    holidaysBuiltinOff: s.holidaysBuiltinOff ?? [],
    checklistCustom: s.checklistCustom ?? [],
  };
}
