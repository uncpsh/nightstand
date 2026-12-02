import { useLayoutEffect, useRef } from 'preact/hooks';

/** iOS segmented control: grey track, white thumb that springs to the selected segment */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const w = wrap.current, t = thumb.current;
    const on = w?.querySelector<HTMLElement>('button.on');
    if (!w || !t || !on) return;
    if (first.current) t.style.transition = 'none';
    t.style.width = `${on.offsetWidth}px`;
    t.style.transform = `translateX(${on.offsetLeft}px)`;
    if (first.current) { void t.offsetWidth; t.style.transition = ''; first.current = false; }
  }, [value]);
  return (
    <div class="ios-seg" ref={wrap} role="tablist">
      <div class="ios-seg-thumb" ref={thumb} aria-hidden="true" />
      {options.map((o) => (
        <button role="tab" aria-selected={o.id === value} class={o.id === value ? 'on' : ''} onClick={() => o.id !== value && onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}
