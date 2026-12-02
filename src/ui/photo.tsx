import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { addPhoto, deletePhoto, getPhotoData, movePhoto, photosOf, photosS, setCover, staysS } from '../data/store';
import type { ID } from '../data/types';
import { Icon } from './icons';
import { confirmDialog, openSheet, toast } from './components';

export const MAX_PHOTOS = 6;

// ---------------- object URL cache ----------------
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();
export function photoUrl(id: ID, size: 'thumb' | 'full'): Promise<string | null> {
  const k = `${id}:${size}`;
  if (cache.has(k)) return Promise.resolve(cache.get(k)!);
  if (!pending.has(k)) {
    pending.set(
      k,
      getPhotoData(id).then((d) => {
        pending.delete(k);
        if (!d) return null;
        const url = URL.createObjectURL(size === 'thumb' ? d.thumb : d.full);
        cache.set(k, url);
        return url;
      }),
    );
  }
  return pending.get(k)!;
}
export function cachedUrl(id: ID | null, size: 'thumb' | 'full') {
  return id ? cache.get(`${id}:${size}`) ?? null : null;
}
export function usePhotoUrl(id: ID | null | undefined, size: 'thumb' | 'full' = 'thumb'): string | null {
  const [url, setUrl] = useState<string | null>(() => (id ? cachedUrl(id, size) : null));
  useEffect(() => {
    let alive = true;
    if (!id) { setUrl(null); return; }
    const c = cachedUrl(id, size);
    if (c) { setUrl(c); return; }
    photoUrl(id, size).then((u) => alive && setUrl(u));
    return () => { alive = false; };
  }, [id, size]);
  return url;
}

/** thin-line hotel drawing for cards without a photo */
export function HotelLine() {
  return (
    <svg class="ph-illus" viewBox="0 0 120 100" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
      <path d="M22 92V24l38-14 38 14v68" />
      <path d="M10 92h100" />
      <path d="M50 92V72a10 10 0 0 1 20 0v20" />
      <path d="M34 34h10v10H34zM55 34h10v10H55zM76 34h10v10H76zM34 54h10v10H34zM76 54h10v10H76z" />
      <path d="M44 66h32" />
    </svg>
  );
}

/** Photo box: shows the image; without one, either a text block or (blank) a warm placeholder with a line drawing. */
export function Ph({
  id, size = 'thumb', text, class: cls, style, onClick, children, textCenter, blank,
}: {
  id: ID | null | undefined; size?: 'thumb' | 'full'; text?: string; class?: string; style?: any; onClick?: () => void; children?: ComponentChildren; textCenter?: boolean;
  /** no photo → warm grey + line drawing instead of repeating the hotel name */
  blank?: boolean;
}) {
  const url = usePhotoUrl(id ?? null, size);
  // photos not yet in the URL cache: shimmer while IndexedDB reads them, then fade in over 300 ms
  const [fresh] = useState(() => !!id && !cachedUrl(id, size));
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setMissing(false);
    if (id && !cachedUrl(id, size)) photoUrl(id, size).then((u) => { if (!u) setMissing(true); });
  }, [id, size]);
  const loading = !!id && !url && !missing;
  return (
    <div class={'ph ' + (loading ? 'skel ' : '') + (!url && !loading && blank ? 'ph-blank ' : '') + (cls || '')} style={style} onClick={onClick}>
      {url ? <img class={fresh ? 'fade-in' : undefined} src={url} alt="" loading="lazy" decoding="async" /> : !loading && blank ? <HotelLine /> : !loading && text ? <div class={'ph-text' + (textCenter ? ' center' : '')}>{text}</div> : null}
      {children}
    </div>
  );
}

// ---------------- compression (§3.5): long side 1080 JPEG .82 + 360 thumb, EXIF dropped by re-encoding ----------------
async function loadImg(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  try {
    await img.decode();
  } catch {
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('无法读取这张图片')); });
  }
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return img;
}
function toBlob(c: HTMLCanvasElement, q: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('压缩失败'))), 'image/jpeg', q));
}
function drawScaled(src: CanvasImageSource, w: number, h: number, maxSide: number): HTMLCanvasElement {
  const s = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
export async function compressImage(file: Blob) {
  const img = await loadImg(file); // browsers apply EXIF orientation when drawing
  const w = img.naturalWidth, h = img.naturalHeight;
  const full = drawScaled(img, w, h, 1080);
  const thumb = drawScaled(full, full.width, full.height, 360);
  return { full: await toBlob(full, 0.82), thumb: await toBlob(thumb, 0.8), w: full.width, h: full.height };
}

export function pickImages(multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = multiple;
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = () => {
      resolve(Array.from(input.files || []));
      input.remove();
    };
    input.click();
  });
}

export async function addPhotosToStay(stayId: ID, files: File[]): Promise<ID[]> {
  const room = MAX_PHOTOS - photosOf(stayId).length;
  if (room <= 0) { toast(`每次入住最多 ${MAX_PHOTOS} 张照片`); return []; }
  const take = files.slice(0, room);
  if (files.length > room) toast(`只能再加 ${room} 张，已保留前 ${room} 张`);
  const ids: ID[] = [];
  for (const f of take) {
    try {
      const data = await compressImage(f);
      const meta = await addPhoto(stayId, data);
      ids.push(meta.id);
    } catch (e) {
      toast('有一张照片读取失败');
    }
  }
  return ids;
}

// ---------------- full-screen viewer ----------------
function ViewerImg({ id }: { id: ID }) {
  const url = usePhotoUrl(id, 'full');
  return url ? <img src={url} alt="" /> : null;
}

export function openViewer(stayId: ID, startId: ID, editable = true) {
  openSheet((close) => <Viewer stayId={stayId} startId={startId} close={close} editable={editable} />, { kind: 'bare' });
}

function Viewer({ stayId, startId, close, editable }: { stayId: ID; startId: ID; close: () => void; editable: boolean }) {
  void photosS.value;
  const list = photosOf(stayId);
  const stay = staysS.value[stayId];
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(Math.max(0, list.findIndex((p) => p.id === startId)));
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = idx * el.clientWidth;
  }, []);
  useEffect(() => {
    if (!list.length) close();
  }, [list.length]);
  const cur = list[Math.min(idx, list.length - 1)];
  if (!cur) return null;
  const isCover = stay?.coverPhotoId === cur.id;
  const scrollTo = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };
  return (
    <div class="viewer">
      <div class="row-between" style={{ padding: 'calc(var(--sat) + 8px) 16px 8px', color: '#fff' }}>
        <button class="icon-btn" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }} onClick={close} aria-label="关闭">
          <Icon name="x" />
        </button>
        <span class="num" style={{ fontSize: 15 }}>{idx + 1} / {list.length}</span>
        <span style={{ width: 44 }} />
      </div>
      <div
        class="viewer-track"
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget as HTMLDivElement;
          setIdx(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
      >
        {list.map((p) => (
          <div key={p.id}><ViewerImg id={p.id} /></div>
        ))}
      </div>
      {editable && (
        <div class="row" style={{ justifyContent: 'center', gap: 12, padding: '12px 16px calc(var(--sab) + 16px)' }}>
          <button class="icon-btn" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }} aria-label="前移" disabled={idx === 0}
            onClick={async () => { await movePhoto(stayId, cur.id, -1); setIdx(idx - 1); scrollTo(idx - 1); }}>
            <Icon name="left" />
          </button>
          <button class="btn small" style={{ background: isCover ? '#fff' : 'rgba(255,255,255,0.16)', color: isCover ? '#000' : '#fff' }}
            onClick={() => setCover(stayId, isCover ? null : cur.id)}>
            {isCover ? '已是封面' : '设为封面'}
          </button>
          <button class="icon-btn" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }} aria-label="后移" disabled={idx >= list.length - 1}
            onClick={async () => { await movePhoto(stayId, cur.id, 1); setIdx(idx + 1); scrollTo(idx + 1); }}>
            <Icon name="right" />
          </button>
          <button class="icon-btn" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }} aria-label="删除"
            onClick={async () => {
              if (await confirmDialog({ title: '删除这张照片？', message: '只删除 App 里的压缩版，相册原图不受影响。', ok: '删除', danger: true })) {
                await deletePhoto(cur.id);
                setIdx(Math.max(0, idx - 1));
              }
            }}>
            <Icon name="trash" />
          </button>
        </div>
      )}
    </div>
  );
}

/** grid of up to 6 photos + add tile */
export function PhotoGrid({ stayId, editable = true, onAdded }: { stayId: ID; editable?: boolean; onAdded?: (ids: ID[]) => void }) {
  void photosS.value;
  const list = photosOf(stayId);
  const stay = staysS.value[stayId];
  const [busy, setBusy] = useState(false);
  return (
    <div class="pgrid">
      {list.map((p) => (
        <Ph key={p.id} id={p.id} onClick={() => openViewer(stayId, p.id, editable)}>
          {stay?.coverPhotoId === p.id && <span class="tag glass" style={{ position: 'absolute', left: 6, top: 6 }}>封面</span>}
        </Ph>
      ))}
      {editable && list.length < MAX_PHOTOS && (
        <button
          class="ph center press"
          style={{ aspectRatio: '1', borderRadius: 16, flexDirection: 'column', gap: 4, color: 'var(--text2)' }}
          disabled={busy}
          onClick={async () => {
            const files = await pickImages(true);
            if (!files.length) return;
            setBusy(true);
            const ids = await addPhotosToStay(stayId, files);
            setBusy(false);
            onAdded?.(ids);
          }}
        >
          <Icon name={busy ? 'clock' : 'plus'} />
          <span style={{ fontSize: 12 }}>{busy ? '处理中' : `${list.length}/${MAX_PHOTOS}`}</span>
        </button>
      )}
    </div>
  );
}
