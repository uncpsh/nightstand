import { useLayoutEffect, useRef } from 'preact/hooks';
import { ready, settingsS } from './data/store';
import { OverlayHost, ToastHost } from './ui/components';
import { Icon } from './ui/icons';
import { lastNavKind, nav, route, savedScroll, TAB_PATHS } from './ui/router';
import { animate, reducedMotion, SPRINGS } from './ui/motion';
import { Home } from './pages/Home';
import { Timeline } from './pages/Timeline';
import { Stats } from './pages/Stats';
import { Settings } from './pages/Settings';
import { StayDetail } from './pages/StayDetail';
import { Live } from './pages/Live';
import { SharePage } from './pages/Share';
import { TripDetail, HotelPage } from './pages/TripHotel';
import { Backfill } from './pages/Backfill';
import { YearReview } from './pages/YearReview';
import { Onboarding } from './pages/Onboarding';
import { openAddSheet } from './pages/flows';

const TABS = [
  { path: '/', label: '足迹', icon: 'map' },
  { path: '/timeline', label: '时间线', icon: 'layers' },
  { path: '/stats', label: '统计', icon: 'chart' },
  { path: '/settings', label: '设置', icon: 'settings' },
];

/**
 * Bottom nav. The black capsule is one element whose two edges are driven by separate springs:
 * the leading edge sets off first, the trailing edge follows ~70 ms later on a softer spring,
 * so mid-way the capsule stretches like a drop of water and flattens slightly, then settles.
 * Icons that shift because the active label appears/disappears slide over (FLIP) instead of jumping.
 */
function BottomNav() {
  const p = route.value.path;
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const st = useRef({ l: 0, r: 0, ready: false, stop: [] as (() => void)[], icons: new Map<string, number>() });

  useLayoutEffect(() => {
    const navEl = navRef.current, pill = pillRef.current;
    if (!navEl || !pill) return;
    const s = st.current;
    const nr = navEl.getBoundingClientRect();
    const btn = navEl.querySelector<HTMLElement>('button.on');
    const icons = Array.from(navEl.querySelectorAll<HTMLElement>('button .ico'));

    // FLIP icons from where they were to where the new layout puts them
    const newPos = new Map(icons.map((el) => [el.dataset.k!, el.getBoundingClientRect().left]));
    if (s.ready && !reducedMotion()) {
      for (const el of icons) {
        const old = s.icons.get(el.dataset.k!);
        const now = newPos.get(el.dataset.k!)!;
        if (old == null || Math.abs(old - now) < 0.5) continue;
        el.style.transition = 'none';
        el.style.transform = `translateX(${old - now}px)`;
        void el.offsetWidth;
        el.style.transition = 'transform var(--spring-nav-ms) var(--spring-nav)';
        el.style.transform = '';
      }
    }
    s.icons = newPos;

    if (!btn) return;
    const br = btn.getBoundingClientRect();
    const L = br.left - nr.left, R = br.right - nr.left;
    const rest = R - L;
    const paint = () => {
      const w = Math.max(10, s.r - s.l);
      const stretch = Math.max(0, w - rest) / rest; // 0 at rest, ~1 when spanning two tabs
      const sy = 1 - 0.08 * Math.min(1, stretch);
      pill.style.width = `${w}px`;
      pill.style.transform = `translateX(${s.l}px) scaleY(${sy.toFixed(4)})`;
    };
    s.stop.forEach((f) => f());
    s.stop = [];
    if (!s.ready || reducedMotion()) {
      s.l = L; s.r = R; s.ready = true;
      paint();
      return;
    }
    const goingRight = L > s.l;
    const lead: 'l' | 'r' = goingRight ? 'r' : 'l';
    const trail: 'l' | 'r' = goingRight ? 'l' : 'r';
    const target = { l: L, r: R };
    s.stop.push(animate(s[lead], target[lead], SPRINGS.nav, (x) => { s[lead] = x; paint(); }));
    const t = window.setTimeout(() => {
      s.stop.push(animate(s[trail], target[trail], SPRINGS.navTrail, (x) => { s[trail] = x; paint(); }));
    }, 70);
    s.stop.push(() => clearTimeout(t));
  }, [p]);

  return (
    <div class="nav-wrap">
      <div class="nav-inner">
        <nav class="nav" ref={navRef}>
          <div class="nav-pill" ref={pillRef} aria-hidden="true" />
          {TABS.map((t) => (
            <button class={p === t.path ? 'on' : ''} onClick={() => p !== t.path && nav(t.path, { replace: true })} aria-label={t.label}>
              <span class="ico" data-k={t.path}><Icon name={t.icon} size={20} /></span>
              {p === t.path && <span class="lbl">{t.label}</span>}
            </button>
          ))}
        </nav>
        <button class="nav-plus" onClick={openAddSheet} aria-label="记一笔"><Icon name="plus" size={26} stroke={2} /></button>
      </div>
    </div>
  );
}

function Page() {
  const r = route.value;
  const [a, b, c] = r.parts;
  if (!a) return <Home />;
  if (a === 'timeline') return <Timeline />;
  if (a === 'stats') return <Stats />;
  if (a === 'settings') return <Settings />;
  if (a === 'backfill') return <Backfill />;
  if (a === 'review') return <YearReview />;
  if (a === 'trip' && b) return <TripDetail id={b} />;
  if (a === 'hotel' && b) return <HotelPage id={b} />;
  if (a === 'stay' && b && c === 'live') return <Live id={b} />;
  if (a === 'stay' && b && c === 'share') return <SharePage id={b} />;
  if (a === 'stay' && b) return <StayDetail id={b} />;
  return <Home />;
}

export function App() {
  const path = route.value.path;
  // Layout effect, so the scroll position is in place before a page-transition snapshot is taken.
  useLayoutEffect(() => {
    const kind = lastNavKind();
    const y = kind === 'pop' || (kind === 'replace' && TAB_PATHS.includes(path)) ? savedScroll(path) : 0;
    window.scrollTo(0, y);
    // content that renders a frame later (map, photos) may not be tall enough yet
    if (y) requestAnimationFrame(() => { if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); });
  }, [path]);
  if (!ready.value) return <div style={{ minHeight: '100dvh', background: 'var(--bg)' }} />;
  if (!settingsS.value.ui.onboarded) return <><Onboarding /><OverlayHost /><ToastHost /></>;
  return (
    <>
      <div key={path + route.value.query.toString()}><Page /></div>
      {TAB_PATHS.includes(path) && <BottomNav />}
      <OverlayHost />
      <ToastHost />
    </>
  );
}
