export function uid(prefix = ''): string {
  const a = new Uint8Array(10);
  crypto.getRandomValues(a);
  const s = Array.from(a, (b) => (b % 36).toString(36)).join('');
  return prefix + Date.now().toString(36) + s;
}

/** Lowercase, NFKC, drop spaces & punctuation (ASCII + CJK). Used by every fuzzy match. */
export function norm(s: string): string {
  return (s || '')
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

function bigrams(s: string): string[] {
  if (s.length < 2) return s ? [s] : [];
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}
/** Dice coefficient on character bigrams of normalized strings, 0..1 */
export function similarity(a: string, b: string): number {
  const x = norm(a), y = norm(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const A = bigrams(x), B = bigrams(y);
  const m = new Map<string, number>();
  for (const g of A) m.set(g, (m.get(g) || 0) + 1);
  let hit = 0;
  for (const g of B) {
    const c = m.get(g);
    if (c) { hit++; m.set(g, c - 1); }
  }
  return (2 * hit) / (A.length + B.length);
}

export const hasCJK = (s: string) => /[㐀-鿿]/.test(s);

export function fmtNum(n: number, digits = 0): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
export function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}
export function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}
export function groupBy<T>(list: T[], key: (t: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const t of list) (out[key(t)] ||= []).push(t);
  return out;
}
export function uniq<T>(list: T[]): T[] {
  return Array.from(new Set(list));
}
export function parseNum(v: string): number | null {
  const s = v.replace(/[,\s]/g, '');
  if (s === '') return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}
export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || (navigator as any).standalone === true;
export const sqmToSqft = (m: number) => m * 10.7639;
export const sqftToSqm = (f: number) => f / 10.7639;
