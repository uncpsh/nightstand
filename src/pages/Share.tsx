// 生成小红书素材：结果卡 + 笔记草稿
import { useEffect, useRef, useState } from 'preact/hooks';
import { D, displayCover, hotelsS, notesOf, photosOf, putStay, settingsS, staysS } from '../data/store';
import { generateDraft } from '../data/noteDraft';
import { hotelDisplayName } from '../data/match';
import type { ID } from '../data/types';
import { renderResultCard } from '../render/card';
import { canvasToPng } from '../render/canvas';
import { copyText, safeName, shareOrDownload } from '../lib/share';
import { confirmDialog, Empty, Toggle, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { Ph } from '../ui/photo';
import { back, route } from '../ui/router';

export function SharePage({ id }: { id: ID }) {
  const s = staysS.value[id];
  const [tab, setTab] = useState<'card' | 'note'>(route.value.query.get('tab') === 'note' ? 'note' : 'card');
  if (!s || !hotelsS.value[s.hotelId]) return <div class="page no-nav"><Empty title="这条记录不存在" /></div>;
  return (
    <div class="page no-nav" style={{ paddingBottom: 'calc(110px + var(--sab))' }}>
      <div class="page-head row-between">
        <button class="icon-btn light" onClick={() => back()} aria-label="返回"><Icon name="left" /></button>
        <div class="seg" style={{ width: 220 }}>
          <button class={tab === 'card' ? 'on' : ''} onClick={() => setTab('card')}>结果卡</button>
          <button class={tab === 'note' ? 'on' : ''} onClick={() => setTab('note')}>笔记草稿</button>
        </div>
        <span style={{ width: 44 }} />
      </div>
      {tab === 'card' ? <CardTab id={id} /> : <NoteTab id={id} />}
    </div>
  );
}

function CardTab({ id }: { id: ID }) {
  const s = staysS.value[id];
  const h = hotelsS.value[s.hotelId];
  const settings = settingsS.value;
  const photos = photosOf(id);
  const [bg, setBg] = useState<ID | null>(displayCover(s));
  const [showPts, setShowPts] = useState(settings.showPointsValueOnCard);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const d = D.value;

  useEffect(() => {
    let alive = true;
    renderResultCard({ stay: s, hotel: h, kind: d.kind[s.id], nights: d.nights[s.id] ?? 0, settings, bgPhotoId: bg, showPointsValue: showPts }).then((c) => {
      if (!alive) return;
      canvasRef.current = c;
      setUrl(c.toDataURL('image/jpeg', 0.85));
    });
    return () => { alive = false; };
  }, [bg, showPts, s, h, settings]);

  const save = async () => {
    if (!canvasRef.current) return;
    setBusy(true);
    try {
      const blob = await canvasToPng(canvasRef.current);
      const r = await shareOrDownload(blob, `${safeName(hotelDisplayName(h))}-结果卡.png`);
      if (r === 'downloaded') toast('图片已下载');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="px col gap-16">
      <div style={{ aspectRatio: '3 / 4', borderRadius: 24, overflow: 'hidden', background: 'var(--placeholder)' }}>
        {url && <img src={url} alt="结果卡预览" style={{ width: '100%', height: '100%' }} />}
      </div>
      <div class="field-label">背景照片</div>
      <div class="hscroll" style={{ padding: 0 }}>
        <button class="ph center" style={{ width: 64, height: 64, borderRadius: 16, background: '#000', color: '#fff', fontSize: 12, boxShadow: bg === null ? '0 0 0 2px var(--bg), 0 0 0 4px var(--text)' : 'none' }} onClick={() => setBg(null)}>纯黑</button>
        {photos.map((p) => (
          <Ph id={p.id} style={{ width: 64, height: 64, borderRadius: 16, boxShadow: bg === p.id ? '0 0 0 2px var(--bg), 0 0 0 4px var(--text)' : 'none' }} onClick={() => setBg(p.id)} />
        ))}
      </div>
      {(s.review.payment === 'points') && (
        <div class="row-between card" style={{ padding: '8px 16px' }}>
          <span>显示积分折合价</span>
          <Toggle checked={showPts} onChange={setShowPts} />
        </div>
      )}
      {!s.review.payment && <div class="t-cap">在「升级与测评 → 会员与预订」里填上支付方式和金额，结果卡上会显示实付。</div>}
      <div class="sticky-foot solid">
        <button class="btn block" disabled={busy || !url} onClick={save}><Icon name="download" size={20} />{busy ? '导出中…' : '保存图片'}</button>
      </div>
    </div>
  );
}

function NoteTab({ id }: { id: ID }) {
  const s = staysS.value[id];
  const h = hotelsS.value[s.hotelId];
  const d = D.value;
  const make = () => generateDraft(s, h, d.kind[s.id], notesOf(id), settingsS.value, d.nights[s.id] ?? 0);
  const [text, setText] = useState(s.xhs.draft);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!s.xhs.draft) {
      const t = make();
      setText(t);
      putStay({ ...s, xhs: { ...s.xhs, draft: t, status: s.xhs.status === 'none' ? 'draft' : s.xhs.status } });
    }
  }, []);

  const onInput = (v: string) => {
    setText(v);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const cur = staysS.value[id];
      putStay({ ...cur, xhs: { ...cur.xhs, draft: v } });
    }, 500);
  };

  return (
    <div class="px col gap-12">
      <div class="t-cap">带标签的随手记已经放进对应段落，可以直接在这里改、挪位置。</div>
      <textarea class="textarea" style={{ minHeight: '58vh', fontSize: 15 }} value={text} onInput={(e) => onInput((e.target as HTMLTextAreaElement).value)} />
      <button class="btn secondary" onClick={async () => {
        if (await confirmDialog({ title: '重新生成草稿？', message: '会用最新的测评和随手记重新生成，你在草稿里改过的内容会被覆盖。', ok: '重新生成' })) {
          const t = make();
          setText(t);
          await putStay({ ...staysS.value[id], xhs: { ...staysS.value[id].xhs, draft: t } });
        }
      }}><Icon name="refresh" size={20} />重新生成</button>
      <div class="sticky-foot solid">
        <button class="btn block" onClick={async () => { (await copyText(text)) ? toast('已复制，去小红书粘贴吧') : toast('复制失败，请长按文字手动复制'); }}>
          <Icon name="copy" size={20} />一键复制
        </button>
      </div>
    </div>
  );
}
