import { signal } from '@preact/signals';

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

window.addEventListener('hashchange', () => {
  scrollMem.set(route.value.path, window.scrollY);
  route.value = parse();
});

export function nav(path: string, opts: { replace?: boolean } = {}) {
  scrollMem.set(route.value.path, window.scrollY);
  const target = '#' + path;
  if (opts.replace) {
    history.replaceState(null, '', target);
    route.value = parse();
  } else {
    depth++;
    location.hash = path;
  }
}

export function back(fallback = '/') {
  if (depth > 0) {
    depth--;
    history.back();
  } else {
    nav(fallback, { replace: true });
  }
}

export function savedScroll(path: string): number {
  return scrollMem.get(path) ?? 0;
}

export const TAB_PATHS = ['/', '/timeline', '/stats', '/settings'];
