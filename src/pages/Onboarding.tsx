// §5.1 首次打开引导
import { useState } from 'preact/hooks';
import { updateUi } from '../data/store';
import { nowISO } from '../lib/dates';
import { isIOS, isStandalone } from '../lib/util';
import { Icon } from '../ui/icons';
import { TiltedStack } from '../ui/illustrations';

const SCREENS = [
  { items: [0, 1, 2], title: '记下住过的每一家', sub: '去了哪里、住了哪家、什么房型，照片和随手记都放在一起，像一本酒店日记。' },
  { items: [3, 4, 1], title: '地图一点点变黑', sub: '美国按州、中国按省，其他国家按国家，住过的地方都会涂上。' },
  { items: [2, 0, 3], title: '挑战住 100 个酒店', sub: '新店自动编号；升级数据、结果卡和笔记草稿，想发小红书时一键生成。' },
];

async function finish() {
  try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
  await updateUi({ onboarded: true, onboardedAt: nowISO() });
}

function Step({ n, children }: { n: number; children: any }) {
  return (
    <div class="row" style={{ gap: 12, alignItems: 'flex-start' }}>
      <span class="icon-btn" style={{ width: 32, height: 32, fontSize: 15, fontWeight: 700 }}>{n}</span>
      <div class="flex1" style={{ paddingTop: 4 }}>{children}</div>
    </div>
  );
}

export function Onboarding() {
  const [i, setI] = useState(0);
  const needA2HS = isIOS() && !isStandalone();
  const total = SCREENS.length + (needA2HS ? 1 : 0);
  const next = () => (i + 1 < total ? setI(i + 1) : finish());

  if (i >= SCREENS.length) {
    return (
      <div class="page no-nav col" style={{ padding: 'calc(var(--sat) + 40px) 24px calc(var(--sab) + 24px)', minHeight: '100dvh' }}>
        <div class="t-large">请先添加到主屏幕</div>
        <div class="t-cap mt-8" style={{ fontSize: 15 }}>再开始记录。否则在 Safari 里记的内容，在主屏幕的 App 里看不到。</div>
        <div class="card card-pad col gap-24 mt-32">
          <Step n={1}><div class="row" style={{ gap: 8 }}>点 Safari 底部的分享按钮 <span class="icon-btn light" style={{ width: 36, height: 36 }}><Icon name="share" size={18} /></span></div></Step>
          <Step n={2}><div class="row" style={{ gap: 8 }}>往下滑，选「添加到主屏幕」 <span class="icon-btn light" style={{ width: 36, height: 36 }}><Icon name="plus" size={18} /></span></div></Step>
          <Step n={3}><div>回到主屏幕，从「Nightstand」图标打开</div></Step>
        </div>
        <div class="flex1" />
        <button class="btn secondary block" onClick={finish}>继续在这里用</button>
      </div>
    );
  }
  const sc = SCREENS[i];
  return (
    <div class="page no-nav col" style={{ padding: 'calc(var(--sat) + 24px) 24px calc(var(--sab) + 24px)', minHeight: '100dvh' }}>
      <div class="row-between">
        <span class="t-cap num">{i + 1} / {total}</span>
        <button class="link-btn t-cap" onClick={() => (needA2HS ? setI(SCREENS.length) : finish())}>跳过</button>
      </div>
      <div class="flex1 col center" key={i} style={{ animation: 'fadeIn 200ms' }}>
        <TiltedStack items={sc.items} height={280} />
        <div class="t-large mt-32" style={{ textAlign: 'center' }}>{sc.title}</div>
        <div class="t-cap mt-8" style={{ textAlign: 'center', fontSize: 15, maxWidth: 300 }}>{sc.sub}</div>
      </div>
      <div class="row center" style={{ gap: 6, marginBottom: 20 }}>
        {Array.from({ length: total }, (_, k) => <span style={{ width: k === i ? 20 : 6, height: 6, borderRadius: 999, background: k === i ? 'var(--text)' : 'var(--chart-2)', transition: 'width 200ms' }} />)}
      </div>
      <button class="btn block" onClick={next}>{i + 1 < total ? '下一步' : '开始记录'}</button>
    </div>
  );
}
