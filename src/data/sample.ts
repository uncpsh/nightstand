// 首次打开带 2 条示例数据：一家美国凯悦、一家亚洲酒店，都标记为示例（不计入任何编号、进度和统计）
import { newHotel, newStay, putHotel, putNote, putStay, settingsS, updateUi } from './store';
import { uid } from '../lib/util';

export async function seedSample() {
  const ph = await putHotel(newHotel({
    nameZh: '纽约柏悦', nameEn: 'Park Hyatt New York', group: 'hyatt', brand: 'park-hyatt',
    cityId: 'sample:nyc', cityName: '纽约', state: '纽约州', stateCode: 'US-NY', country: 'US', countryName: '美国', region: 'us',
    lat: 40.7655, lng: -73.979,
  }));
  const s1 = newStay({ hotelId: ph.id, checkIn: '2026-03-14', checkOut: '2026-03-16', sample: true, flowDone: true, finalRoom: 'Park Suite King', rating: 9 }, 'hyatt', 'USD');
  s1.quickUpgrade = 'upgraded';
  s1.review = {
    ...s1.review, memberStatus: 'hyatt_globalist', channel: 'direct', bookedRoom: 'Park King', rateType: 'award', payment: 'points', points: 90000,
    origRate: 1150, origRateCurrency: 'USD', upgradedRate: 1950, upgradedRateCurrency: 'USD', attempts: ['status', 'email'],
    email: { sent: true, sentDate: '2026-03-10', template: 'A', replied: true, replySummary: '会尽量安排，到店确认' },
    appAvailability: 'suite', areaSqm: 82, view: '中央公园方向', result: 'suite', timing: 'preArrival', reason: 'status',
    benefits: { 'hy-bf': true, 'hy-late': true }, breakfastPeople: 2, lateCheckoutAsked: '16:00', lateCheckoutGot: '16:00',
    pros: ['套房客厅很大', '早餐质量高', '离中央公园近'], cons: ['电梯要等', '浴室有点旧', ''], suitableFor: ['couple', 'student'],
    desk: true, outlets: 'enough', wifiMbps: 180, soundproof: 'good', airportMin: 45, uberEstimate: '$85', returnAgain: 'yes',
  };
  await putStay(s1);
  const t1 = '2026-03-14T15:02:00-04:00';
  await putNote({ id: uid('n'), stayId: s1.id, at: t1, text: '前台说升到了 Park Suite', tags: ['upgrade'], createdAt: t1, updatedAt: t1 });

  const ct = await putHotel(newHotel({
    nameZh: '东京康莱德', nameEn: 'Conrad Tokyo', group: 'hilton', brand: 'conrad',
    cityId: 'sample:tokyo', cityName: '东京', state: '东京都', stateCode: '', country: 'JP', countryName: '日本', region: 'jp',
    lat: 35.6665, lng: 139.763,
  }));
  const s2 = newStay({ hotelId: ct.id, checkIn: '2026-07-20', checkOut: '2026-07-23', sample: true, flowDone: true, finalRoom: 'Bay View King', rating: 8 }, 'hilton', 'JPY');
  s2.quickUpgrade = 'minor';
  s2.review = {
    ...s2.review, memberStatus: 'hilton_gold', channel: 'direct', bookedRoom: 'Deluxe King', rateType: 'member', payment: 'cash', cashTotal: 186000,
    currency: 'JPY', origRate: 62000, origRateCurrency: 'JPY', upgradedRate: 70000, upgradedRateCurrency: 'JPY', attempts: ['status'],
    appAvailability: 'unchecked', areaSqm: 48, view: '东京湾', result: 'minor', timing: 'frontDesk', reason: 'status',
    benefits: { 'hl-bf': true }, breakfastPeople: 1, pros: ['窗外就是东京湾', '床很舒服', ''], cons: ['早餐人多', '', ''],
    suitableFor: ['solo', 'student'], returnAgain: 'price',
  };
  await putStay(s2);
  const t2 = '2026-07-21T08:30:00+09:00';
  await putNote({ id: uid('n'), stayId: s2.id, at: t2, text: '金卡早餐免费，日式定食很好吃', tags: ['breakfast'], createdAt: t2, updatedAt: t2 });

  await updateUi({ sampleSeeded: true, lastChangeAt: null });
  void settingsS;
}
