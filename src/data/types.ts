// Data model — fixed once (see 需求说明 §3). Dates are 'YYYY-MM-DD' strings, never timestamps.
export type ID = string;
export type DateStr = string;
export type ISOTime = string; // full ISO time, e.g. 2026-12-02T15:02:00-05:00

export type Group = 'hyatt' | 'hilton' | 'marriott' | 'ihg' | 'accor' | 'independent' | 'other';
export type Region = 'us' | 'cn' | 'gat' | 'jp' | 'kr' | 'sea' | 'other';
export type EnvColor = 'blue' | 'pink' | 'mint' | 'purple' | 'apricot';
export type Currency = 'USD' | 'CNY' | 'JPY' | 'KRW' | 'HKD' | 'TWD' | 'SGD' | 'THB' | 'MYR' | 'VND' | 'EUR';
export type FxTable = Record<Currency, { usd: number; cny: number }>;

export interface Hotel {
  id: ID;
  nameZh: string;
  nameEn: string;
  aliases: string[];
  group: Group;
  brand: string; // brand id from the built-in list, or free text
  cityId: string; // built-in city id, or 'custom:<id>'
  cityName: string;
  state: string; // 州或省 (Chinese)
  stateCode: string; // 'US-CA' / 'CN-31' / ''
  country: string; // ISO2; HK / MO / TW are their own
  countryName: string;
  region: Region;
  lat: number | null;
  lng: number | null;
  createdAt: ISOTime;
  updatedAt: ISOTime;
}

export interface Trip {
  id: ID;
  name: string;
  color: EnvColor;
  coverPhotoId: ID | null;
  desc: string;
  companions: string[];
  createdAt: ISOTime;
  updatedAt: ISOTime;
}

export type EntryMode = 'live' | 'backfill';
export type QuickUpgrade = 'upgraded' | 'minor' | 'none' | null;
export type UpgradeResult = 'none' | 'minor' | 'higher' | 'suite' | 'premiumSuite' | 'downgrade' | 'pending' | null;
export type Payment = 'cash' | 'points' | 'pointsCash' | 'cert' | 'collab';
export type StageId = 'booked' | 'arrive' | 'room' | 'stay' | 'checkout' | 'privacy';
export type NoteTag = 'upgrade' | 'pro' | 'con' | 'breakfast' | 'staff';
export type XhsStatus = 'none' | 'draft' | 'published';

export interface ChecklistItem {
  id: ID;
  stage: StageId;
  label: string;
  hint?: string;
}

export interface Review {
  memberStatus: string; // snapshot key, e.g. 'hyatt_globalist', 'hilton_gold', 'none'
  // booking
  channel: string | null;
  bookedRoom: string;
  rateType: string | null;
  payment: Payment | null;
  cashTotal: number | null;
  currency: Currency;
  points: number | null;
  origRate: number | null; // 原房型每晚标价
  origRateCurrency: Currency;
  // fx snapshot taken when the stay was saved
  fx: FxTable;
  fxAt: ISOTime;
  // attempts
  attempts: string[];
  email: {
    sent: boolean;
    sentDate: DateStr | null;
    template: 'A' | 'B' | 'C' | null;
    replied: boolean;
    replySummary: string;
  };
  appAvailability: 'suite' | 'noSuite' | 'unchecked' | null;
  // actual
  areaSqm: number | null;
  view: string;
  upgradedRate: number | null; // 升级房型每晚标价
  upgradedRateCurrency: Currency;
  result: UpgradeResult;
  timing: string | null;
  reason: string | null;
  // benefits
  benefits: Record<string, boolean>;
  breakfastPeople: number | null;
  lateCheckoutAsked: string; // 'HH:MM'
  lateCheckoutGot: string;
  // experience
  pros: string[];
  cons: string[];
  suitableFor: string[];
  desk: boolean | null;
  outlets: 'enough' | 'notEnough' | null;
  wifiMbps: number | null;
  soundproof: 'good' | 'ok' | 'bad' | null;
  airportMin: number | null;
  uberEstimate: string;
  returnAgain: 'yes' | 'no' | 'price' | null;
}

export interface Xhs {
  status: XhsStatus;
  publishedDate: DateStr | null;
  url: string;
  likes: number | null;
  saves: number | null;
  comments: number | null;
  draft: string;
  locked: boolean;
  lockedNumber: number | null; // 锁定时的编号值
}

export interface Stay {
  id: ID;
  hotelId: ID;
  tripId: ID | null;
  checkIn: DateStr;
  checkOut: DateStr;
  approx: boolean;
  approxNights: number | null;
  entry: EntryMode;
  cancelled: boolean;
  checkedOut: boolean; // 手动办理了退房
  sample: boolean;
  finalRoom: string;
  rating: number | null;
  coverPhotoId: ID | null;
  createdAt: ISOTime;
  updatedAt: ISOTime;
  checklist: Record<string, boolean>;
  customChecklist: ChecklistItem[];
  quickUpgrade: QuickUpgrade;
  review: Review;
  xhs: Xhs;
  flowDone: boolean; // 退房流程已经走过（或不需要）
}

export interface Note {
  id: ID;
  stayId: ID;
  at: ISOTime;
  text: string;
  tags: NoteTag[];
  createdAt: ISOTime;
  updatedAt: ISOTime;
}

export interface PhotoMeta {
  id: ID;
  stayId: ID;
  w: number;
  h: number;
  order: number;
  isCover: boolean;
  createdAt: ISOTime;
  updatedAt: ISOTime;
}

export interface PhotoData {
  id: ID;
  full: Blob; // 长边 1080, JPEG 0.82, EXIF stripped
  thumb: Blob; // 长边 360
}

export interface Benefit {
  id: ID;
  name: string;
  value: number; // USD
  kind?: 'breakfast'; // breakfast: value per person per night
}

export interface HolidayRange {
  id: ID;
  name: string;
  start: DateStr;
  end: DateStr;
}

export interface Settings {
  id: 'main';
  accountName: string;
  status: Record<Group, string>;
  fx: FxTable;
  pointValue: { hyatt: number; hilton: number }; // US cents per point
  benefits: { hyatt: Benefit[]; hilton: Benefit[] };
  showPointsValueOnCard: boolean;
  backfillCountsForNumber: boolean;
  statsIncludeBackfill: boolean;
  statsIncludeCollab: boolean;
  lastBackupAt: ISOTime | null;
  dataVersion: number;
  displayCurrency: 'USD' | 'CNY';
  holidaysCustom: HolidayRange[];
  holidaysBuiltinOff: string[];
  checklistCustom: ChecklistItem[]; // 「以后每次都加」
  ui: {
    onboarded: boolean;
    onboardedAt: ISOTime | null;
    notePrivacyShown: boolean;
    backupSnoozeUntil: ISOTime | null;
    lastChangeAt: ISOTime | null;
    sampleSeeded: boolean;
  };
}

export type StayStatus = 'cancelled' | 'upcoming' | 'active' | 'done';

export interface BackupData {
  app: 'zhuguo';
  dataVersion: number;
  exportedAt: ISOTime;
  hotels: Hotel[];
  trips: Trip[];
  stays: Stay[];
  notes: Note[];
  photos: PhotoMeta[];
  settings: Settings;
}
