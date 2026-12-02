// §5.12 统计
import { D, hotelsS, settingsS, updateSettings } from '../data/store';
import { computeStats, type Rate } from '../data/stats';
import { collectibleBrandsOf, type Brand } from '../data/brands';
import { useState } from 'preact/hooks';
import { GROUPS } from '../data/constants';
import { fmtDisplay } from '../data/money';
import { hotelDisplayName } from '../data/match';
import type { ComponentChildren } from 'preact';
import { fmtNum, pct } from '../lib/util';
import { LargeTitle } from '../ui/LargeTitle';
import { RollNum } from '../ui/RollNum';
import { Toggle } from '../ui/components';
import { Icon } from '../ui/icons';
import { nav } from '../ui/router';

function Card({ title, children, right }: { title: string; children: ComponentChildren; right?: ComponentChildren }) {
  return (
    <div class="card card-pad">
      <div class="row-between mb-16"><div class="t-title">{title}</div>{right}</div>
      {children}
    </div>
  );
}

function RateRow({ label, r, kind = 'any' }: { label: string; r: Rate; kind?: 'any' | 'suite' | 'free' }) {
  const v = r.n ? r[kind] / r.n : 0;
  return (
    <div class="col" style={{ padding: '10px 0' }}>
      <div class="row-between">
        <span>{label}</span>
        <span class="num" style={{ fontWeight: 600 }}>{r.n ? pct(v) : '—'} <span class="t-cap">n={r.n}</span></span>
      </div>
      <div class="progress mt-8" style={{ height: 6 }}><div style={{ width: `${v * 100}%` }} /></div>
      {r.n > 0 && r.n < 5 && <div class="t-cap mt-8">样本少，仅供参考</div>}
    </div>
  );
}

function Big({ v, l }: { v: ComponentChildren; l: string }) {
  return <div><div class="big-num">{v}</div><div class="t-cap">{l}</div></div>;
}

/** visited brands first (solid); the rest folded to two rows */
function BrandWall({ label, list, visited }: { label: string; list: Brand[]; visited: Set<string> }) {
  const [open, setOpen] = useState(false);
  const sorted = [...list.filter((b) => visited.has(b.id)), ...list.filter((b) => !visited.has(b.id))];
  const got = sorted.filter((b) => visited.has(b.id)).length;
  return (
    <div class="mb-16">
      <div class="row-between mb-8"><span style={{ fontWeight: 600 }}>{label}</span><span class="t-cap num">{got}/{list.length}</span></div>
      <div class={'brand-wall' + (open ? '' : ' folded')} style={open ? { maxHeight: 600 } : undefined}>
        <div class="opts" style={{ gap: 6 }}>
          {sorted.map((b) => <span class={'chip sm static' + (visited.has(b.id) ? ' on' : ' muted')}>{b.label ?? b.zh}</span>)}
        </div>
      </div>
      {list.length > 8 && (
        <button class="fold-btn" onClick={() => setOpen(!open)}>{open ? '收起' : `展开全部 ${list.length} 个品牌`}</button>
      )}
    </div>
  );
}

export function Stats() {
  const d = D.value;
  const hotels = hotelsS.value;
  const settings = settingsS.value;
  const st = computeStats(d, hotels, settings);
  const maxY = Math.max(1, ...st.perYear.map((x) => x.n));
  const latestId = Object.keys(d.hotelNumber).find((id) => d.hotelNumber[id] === d.maxNumber);
  const latest = latestId ? hotels[latestId] : undefined;
  const avgSpend = (k: 'cash' | 'points' | 'pointsCash') => (st.spend[k].nights ? fmtDisplay(st.spend[k].usd / st.spend[k].nights, settings) : '—');

  return (
    <div class="page">
      <div class="page-head"><LargeTitle title="统计" /></div>
      <div class="px col gap-16">
        <Card title="足迹">
          <div class="stat-grid">
            <Big v={<RollNum k="countries" value={d.totals.countries} />} l="国家/地区" />
            <Big v={<RollNum k="cities" value={d.totals.cities} />} l="城市" />
            <Big v={<RollNum k="hotels" value={d.totals.hotels} />} l="酒店" />
            <Big v={<RollNum k="nights" value={d.totals.nights} />} l="晚" />
          </div>
          {st.perYear.length > 0 && (
            <>
              <div class="field-label mt-24 mb-8">每年住了几家</div>
              <div class="bar-chart">
                {st.perYear.slice(-8).map((x) => (
                  <div class="bar">
                    <span class="t-cap num" style={{ color: 'var(--text)' }}>{x.n}</span>
                    <div style={{ height: `${(x.n / maxY) * 80}%` }} />
                    <span class="t-cap num">{String(x.y).slice(2)}年</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {st.topCities.length > 0 && (
            <>
              <div class="field-label mt-24">最常去的城市</div>
              {st.topCities.map((c, i) => (
                <div class="kv"><span>{i + 1}. {c.name}</span><span class="num">{c.n} 次 · {c.nights} 晚</span></div>
              ))}
            </>
          )}
          {st.longest && (
            <button class="kv press" style={{ width: '100%' }} onClick={() => nav(`/stay/${st.longest!.id}`)}>
              <span>住得最久的一次</span>
              <span class="ellipsis" style={{ maxWidth: '60%' }}>{hotelDisplayName(hotels[st.longest.hotelId])} · {d.nights[st.longest.id]}晚</span>
            </button>
          )}
        </Card>

        {(d.maxNumber > 0 || Object.keys(d.predicted).length > 0) && (
        <Card title="挑战进度" right={<span class="t-cap num"><RollNum k="challenge" value={d.maxNumber} />/100</span>}>
          <div class="progress"><div style={{ width: `${Math.min(100, d.maxNumber)}%` }} /></div>
          <div class="kv mt-8"><span>已正式编号</span><span class="num">{d.numberedCount} 家</span></div>
          <div class="kv"><span>最新编号</span><span class="ellipsis" style={{ maxWidth: '62%' }}>{latest ? `第 ${d.maxNumber} 家 · ${hotelDisplayName(latest)}` : '暂无编号'}</span></div>
          {d.lockedL > 0 && <div class="kv"><span>已锁定（发过小红书）</span><span class="num">第1–{d.lockedL}家</span></div>}
          {Object.keys(d.predicted).length > 0 && <div class="kv"><span>即将入住的新店</span><span class="num">{Object.keys(d.predicted).length} 家</span></div>}
          {d.gaps.length > 0 && (
            <div class="row t-cap mt-8" style={{ gap: 6, color: 'var(--text)' }}>
              <Icon name="info" size={16} />锁定段里有空号：第{d.gaps.join('、')}家（对应的记录已删除或合并）
            </div>
          )}
        </Card>
        )}

        <Card title="品牌收集">
          {GROUPS.filter((g) => collectibleBrandsOf(g.id).length).map((g) => (
            <BrandWall label={g.label} list={collectibleBrandsOf(g.id)} visited={st.brandsVisited} />
          ))}
        </Card>

        <Card title="升级实测">
          <div class="row-between"><span>包含补档</span><Toggle checked={settings.statsIncludeBackfill} onChange={(v) => updateSettings({ statsIncludeBackfill: v })} /></div>
          <div class="row-between mt-8"><span>包含合作</span><Toggle checked={settings.statsIncludeCollab} onChange={(v) => updateSettings({ statsIncludeCollab: v })} /></div>
          <div class="hairline mt-16" />
          <RateRow label="任何升级率（含小升级）" r={st.overall} kind="any" />
          <RateRow label="套房升级率" r={st.overall} kind="suite" />
          <RateRow label="免费升级率" r={st.overall} kind="free" />
          <div class="field-label mt-16">三组对照（任何升级率）</div>
          <RateRow label="环球客" r={st.byStatus.globalist} />
          <RateRow label="希尔顿金卡" r={st.byStatus.hiltonGold} />
          <RateRow label="无会员身份" r={st.byStatus.none} />
          <div class="field-label mt-16">按升级方式</div>
          {st.byMethod.filter((m) => m.rate.n > 0).map((m) => <RateRow label={m.label} r={m.rate} />)}
          {!st.byMethod.some((m) => m.rate.n > 0) && <div class="t-cap" style={{ padding: '8px 0' }}>还没有记录升级尝试</div>}
          <div class="field-label mt-16">美国和亚洲</div>
          <RateRow label="美国" r={st.us} />
          <RateRow label="亚洲" r={st.asia} />
          <div class="field-label mt-16">周末和平日</div>
          <RateRow label="周末（含周五或周六晚）" r={st.weekend} />
          <RateRow label="平日" r={st.weekday} />
          <div class="field-label mt-16">节假日</div>
          <RateRow label="节假日" r={st.holiday} />
          <RateRow label="非节假日" r={st.nonHoliday} />
        </Card>

        <Card title="邮件实验">
          {st.email.map((e) => (
            <div class="kv">
              <span>模板 {e.t}</span>
              <span class="num">发 {e.sent} 次 · 升级 {e.success} 次 · {e.sent ? pct(e.success / e.sent) : '—'}{e.sent > 0 && e.sent < 5 ? ' · 样本少' : ''}</span>
            </div>
          ))}
        </Card>

        <Card title="花费与价值" right={<span class="t-cap">按{settings.displayCurrency === 'CNY' ? '人民币' : '美元'}显示</span>}>
          <div class="kv"><span>纯现金 · 每晚平均</span><span class="num">{avgSpend('cash')}</span></div>
          <div class="kv"><span>纯积分 · 每晚平均</span><span class="num">{avgSpend('points')}</span></div>
          <div class="kv"><span>积分+现金 · 每晚平均</span><span class="num">{avgSpend('pointsCash')}</span></div>
          <div class="kv"><span>免费房券</span><span class="num">{st.certN} 次</span></div>
          <div class="kv"><span>合作</span><span class="num">{st.collabN} 次</span></div>
          <div class="kv"><span>累计用了积分</span><span class="num">{fmtNum(st.pointsUsed)} 分</span></div>
          <div class="kv"><span>权益价值合计</span><span class="num">{fmtDisplay(st.benefitTotal, settings)}</span></div>
          <div class="kv"><span>升级省了</span><span class="num">{fmtDisplay(st.savedTotal, settings)}</span></div>
        </Card>

        <Card title="小红书">
          <div class="stat-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <Big v={st.xhs.count} l="已发" />
            <Big v={st.xhs.avgLikes != null ? Math.round(st.xhs.avgLikes) : '—'} l="平均点赞" />
            <Big v={st.xhs.avgSaves != null ? Math.round(st.xhs.avgSaves) : '—'} l="平均收藏" />
          </div>
          {st.xhs.top.length > 0 && <div class="field-label mt-16">收藏最多</div>}
          {st.xhs.top.map((s, i) => (
            <button class="kv press" style={{ width: '100%' }} onClick={() => nav(`/stay/${s.id}`)}>
              <span>{i + 1}. {hotelDisplayName(hotels[s.hotelId])}</span><span class="num">收藏 {s.xhs.saves}</span>
            </button>
          ))}
        </Card>

        <button class="card card-pad row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav('/review')}>
          <Icon name="calendar" />
          <div class="flex1"><div class="t-title">年度回顾</div><div class="t-cap">生成一张 1080×1440 的年度图</div></div>
          <Icon name="right" />
        </button>
      </div>
    </div>
  );
}
