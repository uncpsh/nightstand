// Long-press menu: hold a card → it dips (the :active press), then lifts off the page on a platter
// while the background blurs and darkens, and a menu springs out below (or above when there is no room).
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { openSheet } from './components';
import { Icon } from './icons';
import { reducedMotion } from './motion';

export interface LiftItem { label: string; icon: string; onSelect: () => void }

const HOLD_MS = 420;
const PAD = 8; // platter padding around the card

/** Props to spread on a card root. With no callback it returns nothing, so cards can always call it. */
export function useLongPress(cb?: (el: HTMLElement) => void) {
  const st = useRef({ timer: 0, x: 0, y: 0, id: -1, el: null as HTMLElement | null, fired: false });
  if (!cb) return {};
  const clear = () => {
    clearTimeout(st.current.timer);
    st.current.timer = 0;
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      const s = st.current;
      clear();
      s.fired = false;
      s.x = e.clientX;
      s.y = e.clientY;
      s.id = e.pointerId;
      s.el = e.currentTarget as HTMLElement;
      s.timer = window.setTimeout(() => {
        s.timer = 0;
        s.fired = true;
        cb(s.el!);
      }, HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      const s = st.current;
      if (s.timer && e.pointerId === s.id && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear, // the touch became a scroll
    onClickCapture: (e: Event) => {
      if (st.current.fired) {
        st.current.fired = false;
        e.stopPropagation();
        e.preventDefault();
      }
    },
    onContextMenu: (e: Event) => e.preventDefault(),
  };
}

let probe: HTMLDivElement | null = null;
function safeTop(): number {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top,0px)';
    document.body.appendChild(probe);
  }
  return parseFloat(getComputedStyle(probe).paddingTop) || 0;
}

export function openLiftMenu(el: HTMLElement, items: LiftItem[], onPreview?: () => void) {
  if (!items.length) return;
  let picked: (() => void) | undefined;
  openSheet<void>((close) => <LiftView el={el} items={items} onPreview={onPreview} done={(fn) => { picked = fn; close(); }} />, { kind: 'bare' })
    .then(() => picked?.());
}

function LiftView({ el, items, onPreview, done }: { el: HTMLElement; items: LiftItem[]; onPreview?: () => void; done: (fn?: () => void) => void }) {
  const [closing, setClosing] = useState(false);
  const slot = useRef<HTMLDivElement>(null);
  const armed = useRef(false);

  // the card is mid-press (scaled), so take its untransformed size around its visual centre
  const r = el.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const vw = window.innerWidth, vh = window.innerHeight, top0 = safeTop() + 16, bottom0 = vh - 16;
  const menuH = items.length * 48 + 12, gap = 12;
  const boxW = w + PAD * 2, boxH = h + PAD * 2;
  let lift = 1.03;
  if (boxH * lift > bottom0 - top0 - menuH - gap) lift = Math.max(0.45, (bottom0 - top0 - menuH - gap) / boxH);
  const visH = boxH * lift;
  let visTop = cy - visH / 2;
  let menuTop: number, below = true;
  if (visTop + visH + gap + menuH <= bottom0 && visTop >= top0) menuTop = visTop + visH + gap;
  else if (visTop - gap - menuH >= top0 && visTop + visH <= bottom0) { below = false; menuTop = visTop - gap - menuH; }
  else {
    visTop = Math.min(Math.max(top0, visTop), bottom0 - menuH - gap - visH);
    menuTop = visTop + visH + gap;
  }
  const dy = visTop + visH / 2 - cy;
  const menuLeft = Math.min(Math.max(16, cx - w / 2), vw - 16 - 240);

  useLayoutEffect(() => {
    const clone = el.cloneNode(true) as HTMLElement;
    clone.classList.remove('press');
    clone.style.margin = '0';
    clone.style.width = `${w}px`;
    clone.style.height = `${h}px`;
    clone.style.pointerEvents = 'none';
    clone.removeAttribute('id');
    slot.current!.appendChild(clone);
    el.style.visibility = 'hidden';
    // the finger is still down: ignore the click its release produces
    const arm = () => setTimeout(() => (armed.current = true), 60);
    window.addEventListener('pointerup', arm, { once: true, capture: true });
    return () => {
      el.style.visibility = '';
      window.removeEventListener('pointerup', arm, { capture: true } as any);
    };
  }, []);

  const finish = (fn?: () => void) => {
    if (closing || !armed.current) return;
    setClosing(true);
    setTimeout(() => done(fn), reducedMotion() ? 0 : 200);
  };

  return (
    <div class={'lift' + (closing ? ' closing' : '')}>
      <div class="lift-scrim" onClick={() => finish()} />
      <div
        class="lift-card"
        style={{ left: cx - boxW / 2, top: cy - boxH / 2, width: boxW, height: boxH, '--dy': `${dy}px`, '--lift': lift } as any}
        onClick={() => finish(onPreview)}
      >
        <div ref={slot} />
      </div>
      <div class="lift-menu" role="menu" style={{ left: menuLeft, top: menuTop, transformOrigin: below ? 'top left' : 'bottom left' }}>
        {items.map((it) => (
          <button role="menuitem" onClick={() => finish(it.onSelect)}>
            <Icon name={it.icon} size={20} />
            <span class="flex1">{it.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
