import { useEffect, useRef, useState } from 'preact/hooks';
import { D, hotelsS, settingsS, todayS } from '../data/store';
import { renderYearReview } from '../render/review';
import { canvasToPng } from '../render/canvas';
import { shareOrDownload } from '../lib/share';
import { yearOf } from '../lib/dates';
import { Empty, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { back } from '../ui/router';

export function YearReview() {
  const d = D.value;
  const years = Array.from(new Set(d.footprint.map((s) => yearOf(s.checkIn)))).sort((a, b) => b - a);
  const [year, setYear] = useState<number>(years.includes(yearOf(todayS.value)) ? yearOf(todayS.value) : years[0] ?? yearOf(todayS.value));
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!years.length) return;
    let alive = true;
    setUrl(null);
    renderYearReview(d, hotelsS.value, settingsS.value, year).then((c) => {
      if (!alive) return;
      cRef.current = c;
      setUrl(c.toDataURL('image/jpeg', 0.85));
    });
    return () => { alive = false; };
  }, [year, d]);
  return (
    <div class="page no-nav" style={{ paddingBottom: 'calc(110px + var(--sab))' }}>
      <div class="page-head row-between">
        <button class="icon-btn light" onClick={() => back('/stats')} aria-label="返回"><Icon name="left" /></button>
        <div class="t-title">年度回顾</div>
        <span style={{ width: 44 }} />
      </div>
      {!years.length ? <Empty title="还没有可以回顾的年份" sub="住过的酒店会出现在这里" /> : (
        <>
          <div class="hscroll" style={{ padding: '0 20px 12px' }}>
            {years.map((y) => <button class={'chip' + (y === year ? ' on' : '')} onClick={() => setYear(y)}>{y}</button>)}
          </div>
          <div class="px">
            <div style={{ aspectRatio: '3 / 4', borderRadius: 24, overflow: 'hidden', background: 'var(--placeholder)' }}>
              {url && <img src={url} alt="年度回顾预览" style={{ width: '100%', height: '100%' }} />}
            </div>
          </div>
          <div class="sticky-foot solid">
            <button class="btn block" disabled={!url || busy} onClick={async () => {
              if (!cRef.current) return;
              setBusy(true);
              try {
                const r = await shareOrDownload(await canvasToPng(cRef.current), `Nightstand-${year}年度回顾.png`);
                if (r === 'downloaded') toast('图片已下载');
              } finally { setBusy(false); }
            }}><Icon name="download" size={20} />{busy ? '导出中…' : '保存图片'}</button>
          </div>
        </>
      )}
    </div>
  );
}
