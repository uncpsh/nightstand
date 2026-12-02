// Numbers that roll from their old value to the new one.
// Plays only when the value actually changed since it was last shown (or the first time after the
// app opens, counting up from 0) — switching tabs back and forth does not replay it.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { reducedMotion, SPRINGS, springValues } from './motion';

const seen = new Map<string, number>();
const int = (n: number) => String(Math.round(n));

export function RollNum({ k, value, format = int, onUp }: {
  /** identity of the number; the same metric on two pages should share a key */
  k: string;
  value: number;
  format?: (n: number) => string;
  /** called when the value went up since it was last shown (not on first open) */
  onUp?: (el: HTMLElement) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  // first paint shows the starting value; after that the effect owns the text (constant __html, so Preact never rewrites it)
  const [initial] = useState(() => ({ __html: format(seen.has(k) ? seen.get(k)! : 0) }));
  useLayoutEffect(() => {
    const el = ref.current!;
    const had = seen.has(k);
    const from = had ? seen.get(k)! : 0;
    seen.set(k, value);
    const show = (n: number) => { el.textContent = format(n); };
    el.classList.remove('down');
    if (from === value || reducedMotion()) { show(value); return; }
    if (had && value > from) onUp?.(el);

    // ±1: the old digit slides out, the new one slides in (odometer)
    if (Number.isInteger(from) && Number.isInteger(value) && Math.abs(value - from) === 1) {
      el.classList.toggle('down', value < from);
      const o = document.createElement('span');
      o.className = 'r-old';
      o.textContent = format(from);
      const n = document.createElement('span');
      n.className = 'r-new';
      n.textContent = format(value);
      el.replaceChildren(o, n);
      const t = setTimeout(() => show(value), 520);
      return () => { clearTimeout(t); show(value); };
    }

    // larger jumps: count with a decelerating curve that creeps into the target
    const dur = Math.min(1100, 600 + Math.abs(value - from) * 15);
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 4);
      show(from + (value - from) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    show(from);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); show(value); };
  }, [value]);
  return <span class="roll num" ref={ref} dangerouslySetInnerHTML={initial} />;
}

/** a springy scale bump (challenge "+1") */
export function bump(el: Element | null) {
  if (!el || reducedMotion() || !(el as HTMLElement).animate) return;
  const { values, ms } = springValues(SPRINGS.bump, 1, 1, 2.4);
  (el as HTMLElement).animate(values.map((v) => ({ transform: `scale(${v.toFixed(4)})` })), { duration: ms, easing: 'linear' });
}
