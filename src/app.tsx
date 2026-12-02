import { useEffect } from 'preact/hooks';
import { ready, settingsS } from './data/store';
import { OverlayHost, ToastHost } from './ui/components';
import { Icon } from './ui/icons';
import { nav, route, savedScroll, TAB_PATHS } from './ui/router';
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

function BottomNav() {
  const p = route.value.path;
  return (
    <div class="nav-wrap">
      <div class="nav-inner">
        <nav class="nav">
          {TABS.map((t) => (
            <button class={p === t.path ? 'on' : ''} onClick={() => p !== t.path && nav(t.path, { replace: true })} aria-label={t.label}>
              <Icon name={t.icon} size={20} />
              {p === t.path && <span>{t.label}</span>}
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
  useEffect(() => {
    const y = TAB_PATHS.includes(path) ? savedScroll(path) : 0;
    requestAnimationFrame(() => window.scrollTo(0, y));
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
