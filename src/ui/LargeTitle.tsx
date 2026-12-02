import { useRef } from 'preact/hooks';
import { useScrollLinks } from './motion';

/**
 * Tab-page title. Scrolling up shrinks and fades the large title as it rises, while the same title
 * settles into a frosted top bar — so the big title appears to collapse into the bar.
 */
export function LargeTitle({ title }: { title: string }) {
  const lt = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const tt = useRef<HTMLDivElement>(null);
  useScrollLinks(() => [
    [lt.current, 'ltOut', 0, 44],
    [bg.current, 'barIn', 8, 48],
    [tt.current, 'barTitleIn', 22, 50],
  ], []);
  return (
    <>
      <div class="topbar" aria-hidden="true">
        <div class="topbar-bg" ref={bg} />
        <div class="topbar-title" ref={tt}><span>{title}</span></div>
      </div>
      <div class="t-large lt" ref={lt}>{title}</div>
    </>
  );
}
