import { computed, signal } from '@preact/signals';
import type { ComponentChildren, JSX, VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';
import { animate, reducedMotion, releaseVelocity, SPRINGS } from './motion';

// ---------------- overlays (sheets / dialogs) ----------------
interface Overlay {
  id: number;
  kind: 'sheet' | 'dialog' | 'bare';
  full?: boolean;
  dismissable?: boolean;
  render: (close: (v?: any) => void) => VNode;
  close: (v?: any) => void;
  /** resolve and remove without the exit animation (the sheet was already flicked off-screen) */
  closeNow: () => void;
  closing?: boolean;
}
const overlays = signal<Overlay[]>([]);
let seq = 0;
const removeOverlay = (id: number) => { overlays.value = overlays.value.filter((o) => o.id !== id); };
/** true while any sheet, dialog or menu is open */
export const overlayOpen = computed(() => overlays.value.some((o) => !o.closing));

export function openSheet<T = any>(
  render: (close: (v?: T) => void) => VNode,
  opts: { full?: boolean; dismissable?: boolean; kind?: Overlay['kind'] } = {},
): Promise<T | undefined> {
  return new Promise((resolve) => {
    const id = ++seq;
    const kind = opts.kind ?? 'sheet';
    let settled = false;
    const close = (v?: any) => {
      if (settled) return;
      settled = true;
      resolve(v);
      if (kind === 'bare' || reducedMotion()) return removeOverlay(id);
      // keep it mounted while the exit animation plays
      overlays.value = overlays.value.map((o) => (o.id === id ? { ...o, closing: true } : o));
      setTimeout(() => removeOverlay(id), kind === 'dialog' ? 160 : 230);
    };
    const closeNow = () => {
      if (!settled) { settled = true; resolve(undefined); }
      removeOverlay(id);
    };
    overlays.value = [...overlays.value, { id, kind, full: opts.full, dismissable: opts.dismissable ?? true, render, close, closeNow }];
  });
}
export function closeAllOverlays() {
  for (const o of overlays.value.slice().reverse()) o.close(undefined);
}

function OverlayItem({ o }: { o: Overlay }) {
  return o.render(o.close);
}

/**
 * Bottom sheet. Springs in; slides out on close. Hold the top (grab bar / header) and drag:
 * it follows the finger, and on release either flies off (dragged past 1/3, or flicked down fast)
 * carrying the flick's speed, or springs back into place.
 */
function SheetFrame({ o }: { o: Overlay }) {
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  const g = useRef<{ id: number; y0: number; dy: number; active: boolean; samples: [number, number][] } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const eatClick = useRef(false);
  useEffect(() => () => stop.current?.(), []);

  const setY = (y: number) => {
    const el = sheet.current;
    if (!el) return;
    el.style.transform = Math.abs(y) > 0.01 ? `translateY(${y}px)` : '';
    if (scrim.current) scrim.current.style.opacity = String(1 - Math.min(1, Math.max(0, y) / (el.offsetHeight || 1)));
  };
  const end = () => {
    const s = g.current;
    g.current = null;
    if (!s?.active) return;
    eatClick.current = true;
    setTimeout(() => (eatClick.current = false), 0);
    const v = releaseVelocity(s.samples);
    const h = sheet.current?.offsetHeight ?? 0;
    if (o.dismissable && (s.dy > h / 3 || v > 600)) {
      let gone = false;
      stop.current = animate(s.dy, h + 40, SPRINGS.sheet, (y) => {
        setY(y);
        if (!gone && y >= h) { gone = true; stop.current?.(); o.closeNow(); }
      }, { velocity: Math.max(v, 500), onDone: () => !gone && o.closeNow() });
    } else {
      stop.current = animate(s.dy, 0, SPRINGS.sheet, setY, { velocity: v });
    }
  };

  return (
    <div>
      <div ref={scrim} class={'scrim' + (o.closing ? ' closing' : '')} onClick={() => o.dismissable && o.close(undefined)} />
      <div
        ref={sheet}
        class={'sheet' + (o.full ? ' full' : '') + (entered ? ' entered' : '') + (o.closing ? ' closing' : '')}
        role="dialog"
        onAnimationEnd={(e) => { if (e.target === e.currentTarget && e.animationName === 'sheetUp') setEntered(true); }}
        onPointerDown={(e) => {
          const el = sheet.current!;
          const t = e.target as Element;
          if (o.closing || t.closest('input, textarea, select')) return;
          if (e.clientY - el.getBoundingClientRect().top > 64 && !t.closest('.sheet-head')) return;
          g.current = { id: e.pointerId, y0: e.clientY, dy: 0, active: false, samples: [[e.timeStamp, e.clientY]] };
        }}
        onPointerMove={(e) => {
          const s = g.current;
          if (!s || e.pointerId !== s.id) return;
          const raw = e.clientY - s.y0;
          if (!s.active) {
            if (Math.abs(raw) < 6) return;
            s.active = true;
            stop.current?.();
            setEntered(true);
            try { sheet.current!.setPointerCapture(e.pointerId); } catch { /* ignore */ }
          }
          // upward, or downward on a sheet that can't be dismissed: rubber-band
          s.dy = raw < 0 ? -Math.pow(-raw, 0.7) : o.dismissable ? raw : Math.pow(raw, 0.7);
          s.samples.push([e.timeStamp, e.clientY]);
          if (s.samples.length > 8) s.samples.shift();
          setY(s.dy);
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onClickCapture={(e) => { if (eatClick.current) { e.stopPropagation(); e.preventDefault(); } }}
      >
        <div class="sheet-grab" />
        <OverlayItem o={o} />
      </div>
    </div>
  );
}

export function OverlayHost() {
  const list = overlays.value;
  const open = list.filter((o) => !o.closing).length;
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
  }, [open]);
  return (
    <>
      {list.map((o) => {
        if (o.kind === 'bare') return <OverlayItem key={o.id} o={o} />;
        if (o.kind === 'dialog')
          return (
            <div key={o.id}>
              <div class={'scrim dialog-scrim' + (o.closing ? ' closing' : '')} onClick={() => o.dismissable && o.close(undefined)} />
              <div class={'dialog' + (o.closing ? ' closing' : '')} role="dialog"><OverlayItem o={o} /></div>
            </div>
          );
        return <SheetFrame key={o.id} o={o} />;
      })}
    </>
  );
}

export function SheetHead({ title, onClose, right }: { title?: ComponentChildren; onClose?: () => void; right?: ComponentChildren }) {
  return (
    <div class="sheet-head">
      <h2 class="flex1 ellipsis">{title}</h2>
      {right}
      {onClose && (
        <button class="icon-btn light" onClick={onClose} aria-label="关闭">
          <Icon name="x" size={20} />
        </button>
      )}
    </div>
  );
}

export function confirmDialog(o: { title: string; message?: string; ok?: string; cancel?: string; danger?: boolean }): Promise<boolean> {
  return openSheet<boolean>(
    (close) => (
      <div>
        <h3>{o.title}</h3>
        {o.message && <p>{o.message}</p>}
        <div class="btns">
          <button class="btn secondary" onClick={() => close(false)}>{o.cancel ?? '取消'}</button>
          <button class={'btn' + (o.danger ? ' danger' : '')} onClick={() => close(true)}>{o.ok ?? '确定'}</button>
        </div>
      </div>
    ),
    { kind: 'dialog' },
  ).then((v) => !!v);
}

export function alertDialog(title: string, message?: string, ok = '知道了'): Promise<void> {
  return openSheet<void>(
    (close) => (
      <div>
        <h3>{title}</h3>
        {message && <p>{message}</p>}
        <div class="btns"><button class="btn" onClick={() => close()}>{ok}</button></div>
      </div>
    ),
    { kind: 'dialog' },
  ).then(() => undefined);
}

/** action menu (⋯) */
export function actionMenu(title: string | null, items: { label: string; icon?: string; danger?: boolean; onSelect: () => void }[]) {
  return openSheet((close) => (
    <>
      {title && <SheetHead title={title} />}
      <div class="sheet-body" style={{ paddingTop: title ? 0 : 16 }}>
        {items.map((it) => (
          <button
            class="list-row press"
            style={{ width: '100%', textAlign: 'left' }}
            onClick={() => { close(); setTimeout(it.onSelect, 50); }}
          >
            {it.icon && <Icon name={it.icon} />}
            <span class="flex1" style={{ fontSize: 17 }}>{it.label}</span>
          </button>
        ))}
        <button class="btn secondary block mt-16" onClick={() => close()}>取消</button>
      </div>
    </>
  ));
}

// ---------------- toast ----------------
interface ToastSpec { id: number; text: string; action?: { label: string; fn: () => void } }
const toastS = signal<ToastSpec | null>(null);
let toastTimer: number | undefined;
export function toast(text: string, action?: { label: string; fn: () => void }, ms = 2400) {
  clearTimeout(toastTimer);
  const id = ++seq;
  toastS.value = { id, text, action };
  toastTimer = window.setTimeout(() => {
    if (toastS.value?.id === id) toastS.value = null;
  }, ms);
}
export function ToastHost() {
  const t = toastS.value;
  if (!t) return null;
  return (
    <div class="toast-wrap">
      <div class={'toast' + (t.action ? '' : ' noaction')} key={t.id}>
        <span>{t.text}</span>
        {t.action && (
          <button onClick={() => { t.action!.fn(); toastS.value = null; }}>{t.action.label}</button>
        )}
      </div>
    </div>
  );
}

// ---------------- small controls ----------------
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <label class="toggle" aria-label={label}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
      <span />
    </label>
  );
}

export function ToggleRow({ label, sub, checked, onChange }: { label: string; sub?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div class="list-row">
      <div class="flex1">
        <div>{label}</div>
        {sub && <div class="t-cap">{sub}</div>}
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

export function Opts<T extends string>({
  options, value, onChange, multi, allowNone = true,
}: {
  options: { id: T; label: string }[];
  value: T | T[] | null;
  onChange: (v: any) => void;
  multi?: boolean;
  allowNone?: boolean;
}) {
  const isOn = (id: T) => (multi ? ((value as T[]) || []).includes(id) : value === id);
  return (
    <div class="opts">
      {options.map((o) => (
        <button
          class={'chip' + (isOn(o.id) ? ' on' : '')}
          onClick={() => {
            if (multi) {
              const cur = ((value as T[]) || []).slice();
              onChange(cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur, o.id]);
            } else onChange(isOn(o.id) && allowNone ? null : o.id);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ComponentChildren; hint?: string }) {
  return (
    <div class="field">
      <label>{label}</label>
      {children}
      {hint && <div class="t-cap">{hint}</div>}
    </div>
  );
}

export function TextInput({
  value, onInput, placeholder, type = 'text', inputMode, class: cls, autoFocus, onEnter, maxLength,
}: {
  value: string | number | null | undefined;
  onInput: (v: string) => void;
  placeholder?: string;
  type?: any;
  inputMode?: any;
  class?: string;
  autoFocus?: boolean;
  onEnter?: () => void;
  maxLength?: number;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) setTimeout(() => ref.current?.focus(), 250);
  }, []);
  return (
    <input
      ref={ref}
      class={'input ' + (cls || '')}
      type={type}
      inputMode={inputMode}
      value={value ?? ''}
      placeholder={placeholder}
      maxLength={maxLength}
      onInput={(e) => onInput((e.target as HTMLInputElement).value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } }}
    />
  );
}

export function NumInput({ value, onChange, placeholder, decimals = true }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; decimals?: boolean }) {
  const [txt, setTxt] = useState(value == null ? '' : String(value));
  useEffect(() => {
    const cur = txt.replace(/,/g, '');
    if ((value == null && cur !== '') || (value != null && Number(cur) !== value)) setTxt(value == null ? '' : String(value));
  }, [value]);
  return (
    <input
      class="input num"
      inputMode={decimals ? 'decimal' : 'numeric'}
      value={txt}
      placeholder={placeholder}
      onInput={(e) => {
        const v = (e.target as HTMLInputElement).value;
        setTxt(v);
        const s = v.replace(/[,\s]/g, '');
        if (s === '') onChange(null);
        else if (isFinite(Number(s))) onChange(Number(s));
      }}
    />
  );
}

export function Rating({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div class="rating">
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button class={value === n ? 'on' : ''} onClick={() => onChange(value === n ? null : n)}>{n}</button>
      ))}
    </div>
  );
}

export function Collapse({ head, children, open: openInit = false, onToggle }: { head: ComponentChildren; children: ComponentChildren; open?: boolean; onToggle?: (o: boolean) => void }) {
  const [open, setOpen] = useState(openInit);
  return (
    <div>
      <button class="collapse-head" onClick={() => { setOpen(!open); onToggle?.(!open); }}>
        <div class="flex1">{head}</div>
        <Icon name="down" class={'chev' + (open ? ' open' : '')} />
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}

/** left-swipe to reveal a delete button (§5.3). Follows the finger 1:1; on release the flick's
 *  velocity decides open/closed and carries into the spring, so it glides to rest instead of stopping dead. */
export function SwipeRow({ children, onDelete }: { children: ComponentChildren; onDelete: () => void }) {
  const content = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLDivElement>(null);
  const x = useRef(0);
  const stop = useRef<(() => void) | null>(null);
  const g = useRef<{ x0: number; y0: number; base: number; dir: 0 | 1 | 2; samples: [number, number][] } | null>(null);
  const moved = useRef(false);
  const W = 96;
  useEffect(() => () => stop.current?.(), []);
  const paint = (v: number) => {
    x.current = v;
    if (content.current) content.current.style.transform = Math.abs(v) > 0.05 ? `translateX(${v}px)` : '';
    const p = Math.min(1, Math.max(0, -v / W));
    if (action.current) {
      action.current.style.opacity = String(p);
      action.current.style.transform = `scale(${(0.7 + 0.3 * p).toFixed(3)})`;
    }
  };
  const settle = (to: number, velocity = 0) => {
    stop.current?.();
    stop.current = animate(x.current, to, SPRINGS.sheet, paint, { velocity });
  };
  return (
    <div class="swipe">
      <div class="swipe-action" ref={action}>
        <button aria-label="删除" onClick={() => { settle(0); onDelete(); }}><Icon name="trash" /></button>
      </div>
      <div
        class="swipe-content"
        ref={content}
        onTouchStart={(e) => {
          stop.current?.();
          const t = e.touches[0];
          g.current = { x0: t.clientX, y0: t.clientY, base: x.current, dir: 0, samples: [[e.timeStamp, t.clientX]] };
          moved.current = false;
        }}
        onTouchMove={(e) => {
          const s = g.current;
          if (!s) return;
          const t = e.touches[0];
          const dx = t.clientX - s.x0, dy = t.clientY - s.y0;
          if (s.dir === 0 && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s.dir = Math.abs(dx) > Math.abs(dy) ? 1 : 2;
          if (s.dir !== 1) return;
          moved.current = true;
          let v = s.base + dx;
          if (v > 0) v *= 0.25; // resist past closed
          else if (v < -W) v = -W + (v + W) * 0.35; // resist past the button
          s.samples.push([e.timeStamp, t.clientX]);
          if (s.samples.length > 8) s.samples.shift();
          paint(v);
        }}
        onTouchEnd={() => {
          const s = g.current;
          g.current = null;
          if (!s || s.dir !== 1) return;
          const v = releaseVelocity(s.samples);
          const projected = x.current + v * 0.12; // where the flick would carry it
          settle(projected < -W / 2 ? -W : 0, v);
        }}
        onTouchCancel={() => {
          if (g.current?.dir === 1) settle(0);
          g.current = null;
        }}
        onClickCapture={(e) => {
          if (x.current !== 0 || moved.current) {
            e.stopPropagation();
            e.preventDefault();
            moved.current = false;
            settle(0);
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function Empty({ title, sub, children }: { title: string; sub?: string; children?: ComponentChildren }) {
  return (
    <div class="col" style={{ alignItems: 'center', textAlign: 'center', padding: '32px 20px' }}>
      <div class="t-title">{title}</div>
      {sub && <div class="t-cap mt-8">{sub}</div>}
      {children}
    </div>
  );
}

export function BackButton({ onClick, glass }: { onClick: () => void; glass?: boolean }) {
  return (
    <button class={'icon-btn ' + (glass ? 'glass' : 'light')} onClick={onClick} aria-label="返回">
      <Icon name="left" />
    </button>
  );
}
