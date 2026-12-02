import { signal } from '@preact/signals';
import { reducedMotion } from './motion';

export interface Route { path: string; parts: string[]; query: URLSearchParams }

function parse(): Route {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [p, q] = raw.split('?');
  const path = p.startsWith('/') ? p : '/' + p;
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(q || '') };
}

export const route = signal<Route>(parse());
let depth = 0; // in-app navigation depth, so back() never leaves the app in standalone mode
const scrollMem = new Map<string, number>();

/** how the current route was reached: decides scroll restoration */
let lastKind: 'push' | 'pop' | 'replace' = 'replace';
export const lastNavKind = () => lastKind;

let currentHash = location.hash;
function syncFromLocation() {
  if (location.hash === currentHash) return;
  currentHash = location.hash;
  scrollMem.set(route.value.path, window.scrollY);
  if (lastKind !== 'pop') lastKind = 'pop'; // browser back / forward (or a system edge swipe)
  route.value = parse();
}
window.addEventListener('popstate', syncFromLocation);
window.addEventListener('hashchange', syncFromLocation);

function setRoute() {
  currentHash = location.hash;
  route.value = parse();
}

// Let Preact commit the new route (its renders are scheduled as microtasks) before the snapshot.
const committed = () => new Promise<void>((r) => setTimeout(r, 0));

/** Run a route change inside a View Transition so the page slides (push) or slides back (pop). */
function transition(dir: 'push' | 'pop', update: () => void | Promise<void>) {
  const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void> } };
  if (!doc.startViewTransition || reducedMotion()) {
    void update();
    return;
  }
  const root = document.documentElement;
  root.dataset.nav = dir;
  try {
    const vt = doc.startViewTransition(async () => {
      await update();
      await committed();
    });
    vt.finished.finally(() => {
      if (root.dataset.nav === dir) delete root.dataset.nav;
    });
  } catch {
    delete root.dataset.nav;
    void update();
  }
}

export function nav(path: string, opts: { replace?: boolean; anim?: 'push' | 'pop' } = {}) {
  scrollMem.set(route.value.path, window.scrollY);
  const target = '#' + path;
  if (opts.replace) {
    const go = () => {
      lastKind = opts.anim === 'pop' ? 'pop' : 'replace';
      history.replaceState(null, '', target);
      setRoute();
    };
    if (opts.anim) transition(opts.anim, go);
    else go();
    return;
  }
  depth++;
  transition('push', () => {
    lastKind = 'push';
    history.pushState(null, '', target);
    setRoute();
  });
}

export function back(fallback = '/') {
  if (depth > 0) {
    depth--;
    transition('pop', () => new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.removeEventListener('popstate', finish);
        window.removeEventListener('hashchange', finish);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, 500);
      // registered after the router's own listeners, so the route is already updated when these run
      window.addEventListener('popstate', finish);
      window.addEventListener('hashchange', finish);
      lastKind = 'pop';
      history.back();
    }));
  } else {
    nav(fallback, { replace: true, anim: 'pop' });
  }
}

export function savedScroll(path: string): number {
  return scrollMem.get(path) ?? 0;
}

export const TAB_PATHS = ['/', '/timeline', '/stats', '/settings'];
