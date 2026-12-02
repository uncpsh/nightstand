// Auto-update: when a new version has been deployed, switch to it on its own.
//  - checks for a new version when the app opens, whenever it comes back to the foreground, and hourly
//  - the new service worker downloads in the background; once it is active the page reloads into it,
//    but only at a safe moment: no sheet/menu open, not typing, no unsent note. Otherwise it waits for
//    the next safe moment (sheet closed, page changed, app sent to background).
//  - after the reload a toast says it updated; the version is shown at the bottom of Settings.
import { effect } from '@preact/signals';
import { registerSW } from 'virtual:pwa-register';
import { overlayOpen, toast } from './ui/components';
import { route } from './ui/router';

const FLAG = 'nightstand-updated';

function editing(): boolean {
  const a = document.activeElement as HTMLElement | null;
  if (a && (a.matches('input, textarea, select') || a.isContentEditable)) return true;
  return Array.from(document.querySelectorAll<HTMLInputElement>('[data-draft]')).some((el) => el.value.trim() !== '');
}

export function setupAutoUpdate() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  let pending = false;
  let reloading = false;

  const tryReload = () => {
    if (!pending || reloading) return;
    const hidden = document.visibilityState === 'hidden';
    if (!hidden && (overlayOpen.value || editing())) return; // wait for a safe moment
    reloading = true;
    try { sessionStorage.setItem(FLAG, '1'); } catch { /* private mode */ }
    location.reload();
  };

  registerSW({
    immediate: true,
    // new version installed and active (skipWaiting + clientsClaim)
    onNeedReload() {
      pending = true;
      tryReload();
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      let last = 0;
      const check = () => {
        if (!navigator.onLine || Date.now() - last < 30_000) return;
        last = Date.now();
        reg.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
        else tryReload(); // going to the background is the least noticeable moment
      });
      setInterval(check, 60 * 60 * 1000);
    },
  });

  // re-try when a sheet closes or the page changes
  effect(() => {
    void overlayOpen.value;
    void route.value;
    setTimeout(tryReload, 300);
  });
  document.addEventListener('focusout', () => setTimeout(tryReload, 300));
}

/** after an update reload: say so once */
export function announceUpdate() {
  try {
    if (sessionStorage.getItem(FLAG)) {
      sessionStorage.removeItem(FLAG);
      setTimeout(() => toast('已更新到最新版本'), 400);
    }
  } catch { /* ignore */ }
}
