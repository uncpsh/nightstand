import { render } from 'preact';
import './styles/base.css';
import { App } from './app';
import { D, loadAll, refreshToday, settingsS, staysS } from './data/store';
import { seedSample } from './data/sample';
import { closeAllOverlays } from './ui/components';
import { nav, route } from './ui/router';
import { installSpringVars } from './ui/motion';
import { announceUpdate, setupAutoUpdate } from './updater';

// keep Safari from page-zooming on pinch (the map handles its own pinch)
document.addEventListener('gesturestart', (e) => e.preventDefault());
// iOS Safari only applies :active (the press-and-spring effect) when a touchstart listener exists
document.addEventListener('touchstart', () => {}, { passive: true });
installSpringVars();

function goLiveIfActive() {
  if (!settingsS.value.ui.onboarded) return;
  const active = D.value.active[0]; // 多条入住中时，优先入住日期最晚的那一条
  if (!active) return;
  const target = `/stay/${active.id}/live`;
  if (route.value.path.startsWith(`/stay/${active.id}`)) return;
  closeAllOverlays();
  nav(target, { replace: route.value.path === '/' });
}

async function start() {
  render(<App />, document.getElementById('app')!);
  await loadAll();
  if (!settingsS.value.ui.sampleSeeded && Object.keys(staysS.value).length === 0) await seedSample();
  // 冷启动：有入住中的记录就直接进入「入住中」
  if (route.value.path === '/') goLiveIfActive();
  announceUpdate();
  setupAutoUpdate();

  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else {
      refreshToday();
      if (hiddenAt && Date.now() - hiddenAt > 30 * 60 * 1000) goLiveIfActive();
    }
  });
  setInterval(refreshToday, 60 * 1000);
}

start();
