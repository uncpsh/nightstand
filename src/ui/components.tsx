import { signal } from '@preact/signals';
import type { ComponentChildren, JSX, VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';

// ---------------- overlays (sheets / dialogs) ----------------
interface Overlay {
  id: number;
  kind: 'sheet' | 'dialog' | 'bare';
  full?: boolean;
  dismissable?: boolean;
  render: (close: (v?: any) => void) => VNode;
  close: (v?: any) => void;
}
const overlays = signal<Overlay[]>([]);
let seq = 0;

export function openSheet<T = any>(
  render: (close: (v?: T) => void) => VNode,
  opts: { full?: boolean; dismissable?: boolean; kind?: Overlay['kind'] } = {},
): Promise<T | undefined> {
  return new Promise((resolve) => {
    const id = ++seq;
    const close = (v?: any) => {
      overlays.value = overlays.value.filter((o) => o.id !== id);
      resolve(v);
    };
    overlays.value = [...overlays.value, { id, kind: opts.kind ?? 'sheet', full: opts.full, dismissable: opts.dismissable ?? true, render, close }];
  });
}
export function closeAllOverlays() {
  for (const o of overlays.value.slice().reverse()) o.close(undefined);
}

function OverlayItem({ o }: { o: Overlay }) {
  return o.render(o.close);
}

export function OverlayHost() {
  const list = overlays.value;
  useEffect(() => {
    document.body.style.overflow = list.length ? 'hidden' : '';
  }, [list.length]);
  return (
    <>
      {list.map((o) => {
        if (o.kind === 'bare') return <OverlayItem key={o.id} o={o} />;
        if (o.kind === 'dialog')
          return (
            <div key={o.id}>
              <div class="scrim dialog-scrim" onClick={() => o.dismissable && o.close(undefined)} />
              <div class="dialog" role="dialog"><OverlayItem o={o} /></div>
            </div>
          );
        return (
          <div key={o.id}>
            <div class="scrim" onClick={() => o.dismissable && o.close(undefined)} />
            <div class={'sheet' + (o.full ? ' full' : '')} role="dialog">
              <div class="sheet-grab" />
              <OverlayItem o={o} />
            </div>
          </div>
        );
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

/** left-swipe to reveal a delete button (§5.3) */
export function SwipeRow({ children, onDelete }: { children: ComponentChildren; onDelete: () => void }) {
  const [x, setX] = useState(0);
  const st = useRef<{ x0: number; y0: number; base: number; dir: 0 | 1 | 2; moved: boolean } | null>(null);
  const W = 96;
  return (
    <div class="swipe">
      <div class="swipe-action" style={{ opacity: x < -8 ? 1 : 0 }}>
        <button aria-label="删除" onClick={() => { setX(0); onDelete(); }}><Icon name="trash" /></button>
      </div>
      <div
        class="swipe-content"
        style={{ transform: `translateX(${x}px)`, transition: st.current?.dir === 1 ? 'none' : undefined }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          st.current = { x0: t.clientX, y0: t.clientY, base: x, dir: 0, moved: false };
        }}
        onTouchMove={(e) => {
          const s = st.current;
          if (!s) return;
          const t = e.touches[0];
          const dx = t.clientX - s.x0, dy = t.clientY - s.y0;
          if (s.dir === 0 && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s.dir = Math.abs(dx) > Math.abs(dy) ? 1 : 2;
          if (s.dir === 1) {
            s.moved = true;
            setX(Math.max(-W - 24, Math.min(0, s.base + dx)));
          }
        }}
        onTouchEnd={() => {
          const s = st.current;
          if (s?.dir === 1) setX((cur) => (cur < -W / 2 ? -W : 0));
          setTimeout(() => (st.current = null), 0);
        }}
        onClickCapture={(e) => {
          if (x !== 0 || st.current?.moved) {
            e.stopPropagation();
            e.preventDefault();
            setX(0);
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
