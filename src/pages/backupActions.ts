// 备份 / 恢复 / CSV（§5.14）
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { db } from '../data/db';
import { D, hotelsS, loadAll, notesS, photosS, settingsS, staysS, tripsS, updateSettings } from '../data/store';
import { DATA_VERSION, CHANNELS, PAYMENTS, RATE_TYPES, RESULTS, TIMINGS, REASONS, ATTEMPTS, RETURN_AGAIN, groupLabel, optLabel, regionLabel, statusFull } from '../data/constants';
import { normalizeSettings, normalizeStay } from '../data/defaults';
import { brandLabel } from '../data/brands';
import type { BackupData, PhotoData, PhotoMeta } from '../data/types';
import { localToday, nowISO } from '../lib/dates';
import { shareOrDownload } from '../lib/share';
import { toast } from '../ui/components';

function snapshot(): BackupData {
  return {
    app: 'zhuguo',
    dataVersion: DATA_VERSION,
    exportedAt: nowISO(),
    hotels: Object.values(hotelsS.value),
    trips: Object.values(tripsS.value),
    stays: Object.values(staysS.value),
    notes: Object.values(notesS.value),
    photos: Object.values(photosS.value),
    settings: settingsS.value,
  };
}

const stamp = () => localToday().replace(/-/g, '');

export async function buildBackup(kind: 'quick' | 'full'): Promise<{ blob: Blob; name: string }> {
  if (kind === 'quick') {
    return { blob: new Blob([JSON.stringify(snapshot())], { type: 'application/json' }), name: `Nightstand-快速备份-${stamp()}.json` };
  }
  const files: Zippable = { 'data.json': [strToU8(JSON.stringify(snapshot())), { level: 6 }] };
  const metas = Object.values(photosS.value);
  const datas = await db.photoData.bulkGet(metas.map((m) => m.id));
  for (const d of datas) {
    if (!d) continue;
    files[`photos/${d.id}.jpg`] = [new Uint8Array(await d.full.arrayBuffer()), { level: 0 }];
    files[`photos/${d.id}_thumb.jpg`] = [new Uint8Array(await d.thumb.arrayBuffer()), { level: 0 }];
  }
  return { blob: new Blob([zipSync(files)], { type: 'application/zip' }), name: `Nightstand-完整备份-${stamp()}.zip` };
}

export async function runBackup(kind: 'quick' | 'full'): Promise<boolean> {
  try {
    if (kind === 'full') toast('正在打包照片…');
    const { blob, name } = await buildBackup(kind);
    const r = await shareOrDownload(blob, name);
    if (r === 'cancelled') return false;
    await updateSettings((s) => ({ ...s, lastBackupAt: nowISO(), ui: { ...s.ui, backupSnoozeUntil: null } }));
    toast(r === 'downloaded' ? '备份文件已下载' : '备份完成');
    return true;
  } catch (e: any) {
    toast('备份失败：' + (e?.message || '未知错误'));
    return false;
  }
}

export async function readBackupFile(file: File): Promise<{ data: BackupData; photoData: PhotoData[] }> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  let data: BackupData;
  const photoData: PhotoData[] = [];
  if (isZip) {
    const files = unzipSync(buf);
    if (!files['data.json']) throw new Error('压缩包里没有 data.json');
    data = JSON.parse(strFromU8(files['data.json']));
    for (const [path, bytes] of Object.entries(files)) {
      const m = path.match(/^photos\/(.+?)(_thumb)?\.jpg$/);
      if (!m || m[2]) continue;
      const id = m[1];
      const thumb = files[`photos/${id}_thumb.jpg`];
      photoData.push({ id, full: new Blob([bytes], { type: 'image/jpeg' }), thumb: new Blob([thumb ?? bytes], { type: 'image/jpeg' }) });
    }
  } else {
    data = JSON.parse(new TextDecoder().decode(buf));
  }
  if (data?.app !== 'zhuguo' || !Array.isArray(data.stays)) throw new Error('这不是「Nightstand」的备份文件');
  return { data: migrateBackup(data), photoData };
}

/** bring an older backup up to the current data version */
function migrateBackup(d: BackupData): BackupData {
  const settings = normalizeSettings(d.settings);
  return {
    ...d,
    dataVersion: DATA_VERSION,
    hotels: d.hotels ?? [],
    trips: d.trips ?? [],
    notes: d.notes ?? [],
    photos: d.photos ?? [],
    stays: (d.stays ?? []).map((s) => normalizeStay(s, settings)),
    settings,
  };
}

const newer = <T extends { updatedAt?: string; createdAt?: string }>(a: T | undefined, b: T) =>
  !a || (b.updatedAt ?? b.createdAt ?? '') > (a.updatedAt ?? a.createdAt ?? '');

export async function applyRestore(data: BackupData, photoData: PhotoData[], mode: 'overwrite' | 'merge') {
  const incomingData = new Map(photoData.map((p) => [p.id, p]));
  const existingDataIds = new Set((await db.photoData.toCollection().primaryKeys()) as string[]);
  const hasData = (id: string) => incomingData.has(id) || existingDataIds.has(id);

  await db.transaction('rw', [db.hotels, db.trips, db.stays, db.notes, db.photos, db.photoData, db.settings], async () => {
    if (mode === 'overwrite') {
      await Promise.all([db.hotels.clear(), db.trips.clear(), db.stays.clear(), db.notes.clear(), db.photos.clear()]);
      await db.hotels.bulkPut(data.hotels);
      await db.trips.bulkPut(data.trips);
      await db.stays.bulkPut(data.stays);
      await db.notes.bulkPut(data.notes);
      const metas = data.photos.filter((p) => hasData(p.id));
      await db.photoData.bulkPut(photoData.filter((p) => metas.some((m) => m.id === p.id)));
      await db.photos.bulkPut(metas);
      const keep = new Set(metas.map((m) => m.id));
      const orphan = Array.from(existingDataIds).filter((id) => !keep.has(id));
      await db.photoData.bulkDelete(orphan);
      const cur = settingsS.value;
      await db.settings.put({ ...data.settings, ui: { ...data.settings.ui, onboarded: true, sampleSeeded: true, onboardedAt: cur.ui.onboardedAt ?? nowISO() } });
    } else {
      const merge = async <T extends { id: string; updatedAt?: string; createdAt?: string }>(table: any, incoming: T[], current: Record<string, T>) => {
        const put = incoming.filter((x) => newer(current[x.id], x));
        if (put.length) await table.bulkPut(put);
        return put;
      };
      await merge(db.hotels, data.hotels, hotelsS.value);
      await merge(db.trips, data.trips, tripsS.value);
      await merge(db.stays, data.stays, staysS.value);
      await merge(db.notes, data.notes, notesS.value);
      const metas = data.photos.filter((p) => hasData(p.id)) as PhotoMeta[];
      const put = await merge(db.photos, metas, photosS.value);
      const ids = new Set(put.map((p) => p.id));
      await db.photoData.bulkPut(photoData.filter((p) => ids.has(p.id) || !existingDataIds.has(p.id)));
    }
  });
  await loadAll();
}

// ---------------- CSV ----------------
const esc = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportCSV() {
  const d = D.value;
  const head = [
    '酒店中文名', '酒店英文名', '集团', '品牌', '城市', '州或省', '国家/地区', '地区', '旅行', '入住日期', '退房日期', '晚数', '日期是大概的', '录入方式', '状态',
    '类型', '编号', '订的房型', '最终房型', '总评', '会员身份', '预订渠道', '房价类型', '支付方式', '现金总价', '币种', '积分', '原房型每晚标价', '升级房型每晚标价',
    '升级尝试', '升级结果', '升级时机', '升级原因', '邮件模板', '面积㎡', '景观', '会不会再住', '优点', '槽点', '小红书状态', '点赞', '收藏', '评论',
  ];
  const statusText = { cancelled: '已取消', upcoming: '即将入住', active: '入住中', done: '已完成' } as const;
  const rows = Object.values(staysS.value)
    .filter((s) => !s.sample && hotelsS.value[s.hotelId])
    .sort((a, b) => (a.checkIn < b.checkIn ? -1 : 1))
    .map((s) => {
      const h = hotelsS.value[s.hotelId];
      const r = s.review;
      const k = d.kind[s.id];
      return [
        h.nameZh, h.nameEn, groupLabel(h.group), h.brand ? brandLabel(h.brand) : '', h.cityName, h.state, h.countryName, regionLabel(h.region),
        s.tripId ? tripsS.value[s.tripId]?.name ?? '' : '', s.approx ? s.checkIn.slice(0, 7) : s.checkIn, s.approx ? '' : s.checkOut, d.nights[s.id] ?? '',
        s.approx ? '是' : '', s.entry === 'live' ? '实时' : '补档', statusText[d.status[s.id]],
        k?.k === 'new' ? '新店' : k?.k === 'upcomingNew' ? '新店（预计）' : k?.k === 'revisit' ? '回访' : k?.k === 'backfill' ? '补档' : '',
        k?.k === 'new' || k?.k === 'upcomingNew' ? k.n : '', r.bookedRoom, s.finalRoom, s.rating ?? '', statusFull(r.memberStatus),
        optLabel(CHANNELS, r.channel), optLabel(RATE_TYPES, r.rateType), optLabel(PAYMENTS, r.payment), r.cashTotal ?? '', r.cashTotal != null ? r.currency : '',
        r.points ?? '', r.origRate != null ? `${r.origRate} ${r.origRateCurrency}` : '', r.upgradedRate != null ? `${r.upgradedRate} ${r.upgradedRateCurrency}` : '',
        r.attempts.map((a) => optLabel(ATTEMPTS, a)).join('、'), RESULTS.find((x) => x.id === r.result)?.label ?? '', optLabel(TIMINGS, r.timing), optLabel(REASONS, r.reason),
        r.email.sent ? r.email.template ?? '已发' : '', r.areaSqm ?? '', r.view, optLabel(RETURN_AGAIN, r.returnAgain),
        r.pros.filter(Boolean).join('；'), r.cons.filter(Boolean).join('；'), { none: '未写', draft: '草稿', published: '已发' }[s.xhs.status],
        s.xhs.likes ?? '', s.xhs.saves ?? '', s.xhs.comments ?? '',
      ];
    });
  const csv = '﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  const r = await shareOrDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `Nightstand-入住-${stamp()}.csv`);
  if (r === 'downloaded') toast('CSV 已下载');
}

export async function storageUsage(): Promise<string> {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e?.usage) return '—';
    const mb = e.usage / 1024 / 1024;
    return mb < 1 ? `${Math.round(e.usage / 1024)} KB` : `${mb.toFixed(1)} MB`;
  } catch {
    return '—';
  }
}
