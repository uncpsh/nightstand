// Motion primitives: damped springs, used two ways
//  1. as CSS easing — sampled into `linear()` curves and published as CSS variables
//  2. as a JS animator for gestures, where the release velocity carries into the spring
import { useLayoutEffect } from 'preact/hooks';

export interface Spring { stiffness: number; damping: number; mass?: number }

export const SPRINGS = {
  /** button release: 96% → ~102% → 100% (ζ ≈ 0.25; damping 22 would only reach 100.5%) */
  press: { stiffness: 400, damping: 10 },
  /** bottom-nav capsule, leading edge */
  nav: { stiffness: 320, damping: 26 },
  /** bottom-nav capsule, trailing edge — softer, starts half a beat later */
  navTrail: { stiffness: 260, damping: 25 },
  /** sheets in, swipe rows settling */
  sheet: { stiffness: 340, damping: 32 },
  /** page push / pop: critically damped, no visible overshoot */
  page: { stiffness: 260, damping: 30 },
  /** dialogs, long-press menu: small overshoot */
  pop: { stiffness: 380, damping: 24 },
  /** challenge chip "+1" bump */
  bump: { stiffness: 300, damping: 14 },
} satisfies Record<string, Spring>;

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Simulate x(t) for a spring pulling x toward `to`. Returns evenly spaced samples (1/240 s) until settled. */
export function simulate(s: Spring, from: number, to: number, v0 = 0, eps = 0.001): { xs: number[]; duration: number } {
  const m = s.mass ?? 1;
  const dt = 1 / 240;
  const span = Math.max(Math.abs(to - from), Math.abs(v0) / 10, 1e-6); // impulse (from === to) scales by v0
  let x = from, v = v0, t = 0, still = 0;
  const xs = [x];
  while (t < 3) {
    const a = (-s.stiffness * (x - to) - s.damping * v) / m;
    v += a * dt;
    x += v * dt;
    t += dt;
    xs.push(x);
    if (Math.abs(x - to) / span < eps && Math.abs(v) / span < eps * 10) {
      if (++still > 10) break;
    } else still = 0;
  }
  xs[xs.length - 1] = to;
  return { xs, duration: t };
}

/** A spring as a CSS `linear()` timing function plus its natural duration. */
export function springEasing(s: Spring, points = 60): { easing: string; ms: number } {
  const { xs, duration } = simulate(s, 0, 1);
  const out: string[] = [];
  for (let i = 0; i <= points; i++) out.push((+xs[Math.round((i / points) * (xs.length - 1))].toFixed(4)).toString());
  out[out.length - 1] = '1';
  return { easing: `linear(${out.join(', ')})`, ms: Math.round(duration * 1000) };
}

/** Publish every spring as --spring-<name> / --spring-<name>-ms. Without linear() support the CSS fallbacks stay. */
export function installSpringVars() {
  if (typeof CSS === 'undefined' || !CSS.supports('transition-timing-function', 'linear(0, 1)')) return;
  const root = document.documentElement.style;
  for (const [name, s] of Object.entries(SPRINGS)) {
    const { easing, ms } = springEasing(s);
    root.setProperty(`--spring-${name}`, easing);
    root.setProperty(`--spring-${name}-ms`, `${ms}ms`);
  }
}

/** Keyframe values for a spring released with velocity v0 (units/s), e.g. an impulse around a resting value. */
export function springValues(s: Spring, from: number, to: number, v0: number, frames = 40): { values: number[]; ms: number } {
  const { xs, duration } = simulate(s, from, to, v0);
  const values: number[] = [];
  for (let i = 0; i <= frames; i++) values.push(xs[Math.round((i / frames) * (xs.length - 1))]);
  return { values, ms: Math.round(duration * 1000) };
}

/**
 * Drive a value with a spring on rAF. `velocity` is in units per second, so a gesture's
 * release speed carries straight into the motion. Returns a cancel function.
 */
export function animate(
  from: number,
  to: number,
  s: Spring,
  onFrame: (x: number) => void,
  opts: { velocity?: number; precision?: number; onDone?: () => void } = {},
): () => void {
  if (reducedMotion()) {
    onFrame(to);
    opts.onDone?.();
    return () => {};
  }
  const m = s.mass ?? 1;
  const precision = opts.precision ?? 0.1;
  let x = from, v = opts.velocity ?? 0;
  let last = performance.now();
  let raf = 0;
  let stopped = false;
  const step = (now: number) => {
    if (stopped) return;
    let dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    const h = 1 / 240;
    while (dt > 0) {
      const d = Math.min(h, dt);
      const a = (-s.stiffness * (x - to) - s.damping * v) / m;
      v += a * d;
      x += v * d;
      dt -= d;
    }
    if (Math.abs(x - to) < precision && Math.abs(v) < precision * 10) {
      onFrame(to);
      opts.onDone?.();
      return;
    }
    onFrame(x);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}

/** Release velocity (units/s) from the last ~100 ms of [timeMs, value] samples. */
export function releaseVelocity(samples: [number, number][]): number {
  if (samples.length < 2) return 0;
  const end = samples[samples.length - 1];
  let i = samples.length - 2;
  while (i > 0 && end[0] - samples[i][0] < 100) i--;
  const start = samples[i];
  const dt = (end[0] - start[0]) / 1000;
  return dt > 0 ? (end[1] - start[1]) / dt : 0;
}

// ---------------- scroll-linked animation ----------------
const SCROLL_TIMELINE = typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()');

/**
 * Tie a @keyframes animation to the page scroll between `start` and `end` (px).
 * Uses CSS scroll-driven animations where available (runs on the compositor, no lag behind
 * momentum scrolling); otherwise scrubs a paused animation from a passive scroll listener.
 */
export function scrollLink(el: HTMLElement, name: string, start: number, end: number): () => void {
  const st = el.style as CSSStyleDeclaration & Record<string, string>;
  st.animationName = name;
  st.animationTimingFunction = 'linear';
  st.animationFillMode = 'both';
  if (SCROLL_TIMELINE) {
    st.animationDuration = 'auto';
    st.animationTimeline = 'scroll(root)';
    st.animationRange = `${start}px ${Math.max(end, start + 1)}px`;
    return () => {
      st.animationName = '';
      st.animationTimeline = '';
      st.animationRange = '';
    };
  }
  st.animationDuration = '1s';
  st.animationPlayState = 'paused';
  let raf = 0;
  const update = () => {
    raf = 0;
    const p = Math.min(1, Math.max(0, (window.scrollY - start) / Math.max(1, end - start)));
    st.animationDelay = `${-p * 0.999}s`;
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', onScroll);
    cancelAnimationFrame(raf);
    st.animationName = '';
  };
}

/** Hook form: `links` is computed after layout so ranges can depend on measured positions. */
export function useScrollLinks(compute: () => [HTMLElement | null | undefined, string, number, number][] | null, deps: unknown[]) {
  useLayoutEffect(() => {
    if (reducedMotion()) return;
    const list = compute();
    if (!list) return;
    const undo = list.map(([el, name, a, b]) => (el ? scrollLink(el, name, a, b) : null)).filter(Boolean) as (() => void)[];
    return () => undo.forEach((u) => u());
  }, deps);
}
