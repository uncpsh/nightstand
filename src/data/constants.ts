import type { ChecklistItem, Currency, EnvColor, Group, NoteTag, Region, StageId, UpgradeResult } from './types';

export const DATA_VERSION = 1;

export const GROUPS: { id: Group; label: string }[] = [
  { id: 'hyatt', label: '凯悦' },
  { id: 'hilton', label: '希尔顿' },
  { id: 'marriott', label: '万豪' },
  { id: 'ihg', label: 'IHG' },
  { id: 'accor', label: '雅高' },
  { id: 'independent', label: '独立' },
  { id: 'other', label: '其他' },
];
export const groupLabel = (g: Group) => GROUPS.find((x) => x.id === g)?.label ?? '其他';

export const REGIONS: { id: Region; label: string }[] = [
  { id: 'us', label: '美国' },
  { id: 'cn', label: '中国大陆' },
  { id: 'gat', label: '港澳台' },
  { id: 'jp', label: '日本' },
  { id: 'kr', label: '韩国' },
  { id: 'sea', label: '东南亚' },
  { id: 'other', label: '其他' },
];
export const regionLabel = (r: Region) => REGIONS.find((x) => x.id === r)?.label ?? '其他';

const SEA = new Set(['VN', 'TH', 'MY', 'SG', 'ID', 'PH', 'KH', 'LA', 'MM', 'BN', 'TL']);
export function regionOfCountry(iso2: string): Region {
  if (iso2 === 'US') return 'us';
  if (iso2 === 'CN') return 'cn';
  if (iso2 === 'HK' || iso2 === 'MO' || iso2 === 'TW') return 'gat';
  if (iso2 === 'JP') return 'jp';
  if (iso2 === 'KR') return 'kr';
  if (SEA.has(iso2)) return 'sea';
  return 'other';
}
export const ASIA_REGIONS: Region[] = ['cn', 'gat', 'jp', 'kr', 'sea'];

export const ENV_COLORS: { id: EnvColor; label: string; hex: string }[] = [
  { id: 'blue', label: '雾蓝', hex: '#C5D9F8' },
  { id: 'pink', label: '烟粉', hex: '#F2C6CC' },
  { id: 'mint', label: '薄荷', hex: '#C1E5D3' },
  { id: 'purple', label: '浅紫', hex: '#D5C8EC' },
  { id: 'apricot', label: '浅杏', hex: '#EBD3BA' },
];

export const CURRENCIES: Currency[] = ['USD', 'CNY', 'JPY', 'KRW', 'HKD', 'TWD', 'SGD', 'THB', 'MYR', 'VND', 'EUR'];
export const CUR_SYMBOL: Record<Currency, string> = {
  USD: '$', CNY: '¥', JPY: 'JP¥', KRW: '₩', HKD: 'HK$', TWD: 'NT$', SGD: 'S$', THB: '฿', MYR: 'RM', VND: '₫', EUR: '€',
};
export const CUR_NAME: Record<Currency, string> = {
  USD: '美元', CNY: '人民币', JPY: '日元', KRW: '韩元', HKD: '港币', TWD: '新台币', SGD: '新加坡元', THB: '泰铢', MYR: '马来西亚林吉特', VND: '越南盾', EUR: '欧元',
};
export const COUNTRY_CURRENCY: Record<string, Currency> = {
  US: 'USD', CN: 'CNY', JP: 'JPY', KR: 'KRW', HK: 'HKD', MO: 'HKD', TW: 'TWD', SG: 'SGD', TH: 'THB', MY: 'MYR', VN: 'VND',
  FR: 'EUR', DE: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', PT: 'EUR', AT: 'EUR', BE: 'EUR', GR: 'EUR', IE: 'EUR', FI: 'EUR',
};

// ---------- membership ----------
export const STATUS_OPTIONS: Record<Group, { key: string; label: string; full: string }[]> = {
  hyatt: [
    { key: 'none', label: '无', full: '无会员身份' },
    { key: 'hyatt_discoverist', label: '探索者', full: '凯悦探索者' },
    { key: 'hyatt_explorist', label: '冒险家', full: '凯悦冒险家' },
    { key: 'hyatt_globalist', label: '环球客', full: '环球客' },
  ],
  hilton: [
    { key: 'none', label: '无', full: '无会员身份' },
    { key: 'hilton_silver', label: '银卡', full: '希尔顿银卡' },
    { key: 'hilton_gold', label: '金卡', full: '希尔顿金卡' },
    { key: 'hilton_diamond', label: '钻石卡', full: '希尔顿钻石卡' },
  ],
  marriott: [
    { key: 'none', label: '无', full: '无会员身份' },
    { key: 'marriott_silver', label: '银卡', full: '万豪银卡' },
    { key: 'marriott_gold', label: '金卡', full: '万豪金卡' },
    { key: 'marriott_platinum', label: '白金卡', full: '万豪白金卡' },
    { key: 'marriott_titanium', label: '钛金卡', full: '万豪钛金卡' },
    { key: 'marriott_ambassador', label: '大使', full: '万豪大使' },
  ],
  ihg: [
    { key: 'none', label: '无', full: '无会员身份' },
    { key: 'ihg_silver', label: '银卡', full: 'IHG 银卡' },
    { key: 'ihg_gold', label: '金卡', full: 'IHG 金卡' },
    { key: 'ihg_platinum', label: '白金卡', full: 'IHG 白金卡' },
    { key: 'ihg_diamond', label: '钻石卡', full: 'IHG 钻石卡' },
  ],
  accor: [
    { key: 'none', label: '无', full: '无会员身份' },
    { key: 'accor_silver', label: '银卡', full: '雅高银卡' },
    { key: 'accor_gold', label: '金卡', full: '雅高金卡' },
    { key: 'accor_platinum', label: '白金卡', full: '雅高白金卡' },
    { key: 'accor_diamond', label: '钻石卡', full: '雅高钻石卡' },
  ],
  independent: [{ key: 'none', label: '无', full: '无会员身份' }],
  other: [{ key: 'none', label: '无', full: '无会员身份' }],
};
export function statusFull(key: string): string {
  for (const g of Object.keys(STATUS_OPTIONS) as Group[]) {
    const o = STATUS_OPTIONS[g].find((x) => x.key === key);
    if (o) return o.full;
  }
  return '无会员身份';
}

// ---------- review option lists ----------
type Opt = { id: string; label: string };
export const CHANNELS: Opt[] = [
  { id: 'direct', label: '官网或App' }, { id: 'agency', label: '旅行社或Privé' }, { id: 'ota', label: 'OTA' },
  { id: 'phone', label: '电话' }, { id: 'other', label: '其他' },
];
export const RATE_TYPES: Opt[] = [
  { id: 'flex', label: '灵活价' }, { id: 'prepaid', label: '预付不可退' }, { id: 'member', label: '会员价' },
  { id: 'award', label: '积分兑换' }, { id: 'package', label: '套餐' }, { id: 'other', label: '其他' },
];
export const PAYMENTS: Opt[] = [
  { id: 'cash', label: '纯现金' }, { id: 'points', label: '纯积分' }, { id: 'pointsCash', label: '积分+现金' },
  { id: 'cert', label: '免费房券' }, { id: 'collab', label: '合作置换' },
];
export const ATTEMPTS: Opt[] = [
  { id: 'status', label: '会员身份' }, { id: 'suiteCert', label: '套房券' }, { id: 'email', label: '升级邮件' },
  { id: 'ask', label: '前台开口问' }, { id: 'paid', label: '付费升级' }, { id: 'nothing', label: '什么都没做' },
];
export const APP_AVAIL: Opt[] = [
  { id: 'suite', label: '有空套房' }, { id: 'noSuite', label: '没有空套房' }, { id: 'unchecked', label: '没查' },
];
export const RESULTS: { id: Exclude<UpgradeResult, null>; label: string; short: string }[] = [
  { id: 'none', label: '没升级', short: '没升级' },
  { id: 'minor', label: '小升级', short: '小升级' },
  { id: 'higher', label: '升到更高房型', short: '升到更高房型' },
  { id: 'suite', label: '升到标准套房', short: '升到标准套房' },
  { id: 'premiumSuite', label: '升到高级套房', short: '升到高级套房' },
  { id: 'downgrade', label: '降级或出了问题', short: '降级或出了问题' },
  { id: 'pending', label: '已升级（待细分）', short: '已升级' },
];
export const resultLabel = (r: UpgradeResult) => (r ? RESULTS.find((x) => x.id === r)?.label ?? '' : '');
export const UPGRADED_RESULTS: UpgradeResult[] = ['minor', 'higher', 'suite', 'premiumSuite', 'pending'];
export const SUITE_RESULTS: UpgradeResult[] = ['suite', 'premiumSuite'];
export const TIMINGS: Opt[] = [
  { id: 'booking', label: '预订时确认' }, { id: 'preArrival', label: '入住前 App 已显示' },
  { id: 'frontDesk', label: '前台办理时' }, { id: 'afterCheckIn', label: '入住后换房' },
];
export const REASONS: (Opt & { card: string })[] = [
  { id: 'status', label: '会员身份', card: '身份' }, { id: 'suiteCert', label: '套房券', card: '套房券' },
  { id: 'email', label: '邮件', card: '邮件' }, { id: 'ask', label: '开口问', card: '开口问' },
  { id: 'paid', label: '付费', card: '付费' }, { id: 'unknown', label: '原因不明', card: '运气' },
];
export const SUITABLE: Opt[] = [
  { id: 'student', label: '留学生' }, { id: 'couple', label: '情侣' }, { id: 'family', label: '家庭' },
  { id: 'solo', label: '一个人' }, { id: 'business', label: '商务' },
];
export const SOUNDPROOF: Opt[] = [{ id: 'good', label: '好' }, { id: 'ok', label: '一般' }, { id: 'bad', label: '差' }];
export const RETURN_AGAIN: Opt[] = [{ id: 'yes', label: '会' }, { id: 'no', label: '不会' }, { id: 'price', label: '看价格' }];
export const OUTLETS: Opt[] = [{ id: 'enough', label: '够用' }, { id: 'notEnough', label: '不够' }];
export const optLabel = (list: Opt[], id: string | null | undefined) => (id ? list.find((x) => x.id === id)?.label ?? '' : '');

export const NOTE_TAGS: { id: NoteTag; label: string }[] = [
  { id: 'upgrade', label: '升级' }, { id: 'pro', label: '优点' }, { id: 'con', label: '槽点' },
  { id: 'breakfast', label: '早餐' }, { id: 'staff', label: '员工' },
];

// ---------- checklist ----------
export const STAGES: { id: StageId; label: string }[] = [
  { id: 'booked', label: '订房后' },
  { id: 'arrive', label: '到店' },
  { id: 'room', label: '进房（行李放下前）' },
  { id: 'stay', label: '住店' },
  { id: 'checkout', label: '退房' },
  { id: 'privacy', label: '隐私检查' },
];
export const CHECKLIST: ChecklistItem[] = [
  { id: 'b1', stage: 'booked', label: '订单截图（要打码）', hint: '姓名、订单号、会员号先打码再存' },
  { id: 'b2', stage: 'booked', label: '升级邮件和回复截图', hint: '发出去的邮件和酒店回复各截一张' },
  { id: 'b3', stage: 'booked', label: '入住前一天 App 空套房截图', hint: '截房态页面，之后对照有没有空套房' },
  { id: 'a1', stage: 'arrive', label: '酒店外观', hint: '白天和夜景各一张更好' },
  { id: 'a2', stage: 'arrive', label: '大堂（人少时拍）', hint: '避开人流，横竖各拍一张' },
  { id: 'a3', stage: 'arrive', label: '从电梯到开门录 10–15 秒视频', hint: '一镜到底，开门那一下最出片' },
  { id: 'a4', stage: 'arrive', label: '记下房型官方名称和面积', hint: '以房卡套或 App 上写的为准' },
  { id: 'r1', stage: 'room', label: '门口 0.5 倍广角全景', hint: '站在门口，手机举高一点' },
  { id: 'r2', stage: 'room', label: '各空间对角线', hint: '从一个角拍向对角，空间显得大' },
  { id: 'r3', stage: 'room', label: '套房多出来的空间', hint: '客厅、餐区、衣帽间' },
  { id: 'r4', stage: 'room', label: '白天窗景', hint: '窗帘全开，对焦窗外' },
  { id: 'r5', stage: 'room', label: '夜景', hint: '关掉室内灯再拍，没有反光' },
  { id: 'r6', stage: 'room', label: '卫生间和洗漱品牌', hint: '浴缸、淋浴，洗漱用品拍品牌特写' },
  { id: 'r7', stage: 'room', label: '欢迎卡和欢迎礼（名字打码）', hint: '卡片上的名字发出去之前要打码' },
  { id: 'r8', stage: 'room', label: '官网原房型截图（做对比页用）', hint: '和实际房型做左右对比' },
  { id: 's1', stage: 'stay', label: '早餐或酒廊，以及菜单价格', hint: '拍下价格，方便算权益价值' },
  { id: 's2', stage: 'stay', label: '书桌、插座和网速截图', hint: '测速截图记下 Mbps' },
  { id: 's3', stage: 'stay', label: '泳池和健身房（没人时拍）', hint: '早上刚开门时人最少' },
  { id: 'c1', stage: 'checkout', label: '账单（打码）', hint: '顺便确认没有多收费用' },
  { id: 'c2', stage: 'checkout', label: '确认延迟退房到几点', hint: '记下前台确认的时间' },
  { id: 'p1', stage: 'privacy', label: '姓名已打码', hint: '照片、截图、欢迎卡上的名字' },
  { id: 'p2', stage: 'privacy', label: '订单号已打码', hint: '订单截图、邮件截图' },
  { id: 'p3', stage: 'privacy', label: '会员号已打码', hint: 'App 截图、账单上的会员号' },
  { id: 'p4', stage: 'privacy', label: '房号已打码', hint: '门牌、账单、门口视频里的房号' },
  { id: 'p5', stage: 'privacy', label: '房卡套已打码', hint: '房卡套上通常写着房号和名字' },
];

export const NIGHT_LIMIT = 365;
