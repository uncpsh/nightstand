// Monochrome line illustrations used as "photo cards" (onboarding, empty state). No external images.
const S = { fill: 'none', stroke: 'var(--text)', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

export function IllRoom() {
  return (
    <svg viewBox="0 0 150 200" width="100%" height="100%">
      <rect width="150" height="200" fill="var(--placeholder)" />
      <g {...S}>
        <rect x="88" y="28" width="44" height="58" rx="3" />
        <path d="M110 28v58M88 57h44" />
        <path d="M96 76l8-10 6 6 8-12 10 16" />
        <path d="M16 142v-34a8 8 0 0 1 8-8h70a8 8 0 0 1 8 8v34" />
        <path d="M10 142h104v18H10zM16 160v10M108 160v10" />
        <rect x="24" y="112" width="30" height="14" rx="6" />
        <rect x="62" y="112" width="30" height="14" rx="6" />
        <path d="M128 142V108M120 108h16l-3-14h-10z" />
        <path d="M120 142h16" />
      </g>
    </svg>
  );
}

export function IllWindow() {
  return (
    <svg viewBox="0 0 150 200" width="100%" height="100%">
      <rect width="150" height="200" fill="var(--placeholder)" />
      <g {...S}>
        <rect x="18" y="22" width="114" height="150" rx="4" />
        <path d="M75 22v150M18 120h114" />
        <circle cx="104" cy="54" r="10" />
        <path d="M26 120v-30h12v30M42 120V76h14v44M60 120v-22h10v22M80 120V84h12v36M96 120V96h10v24M110 120V70h14v50" />
        <path d="M46 84h6M46 92h6M46 100h6M114 80h6M114 88h6M114 96h6M84 92h4M84 100h4" />
        <path d="M30 140c10-4 20-4 30 0s20 4 30 0 20-4 30 0" />
      </g>
    </svg>
  );
}

export function IllSuitcase() {
  return (
    <svg viewBox="0 0 150 200" width="100%" height="100%">
      <rect width="150" height="200" fill="var(--placeholder)" />
      <g {...S}>
        <rect x="38" y="62" width="74" height="100" rx="12" />
        <path d="M60 62V46a6 6 0 0 1 6-6h18a6 6 0 0 1 6 6v16" />
        <path d="M58 62v100M92 62v100" />
        <path d="M50 162v10M100 162v10" />
        <rect x="64" y="96" width="22" height="30" rx="4" />
        <path d="M70 106h10M70 114h10" />
      </g>
    </svg>
  );
}

export function IllKey() {
  return (
    <svg viewBox="0 0 150 200" width="100%" height="100%">
      <rect width="150" height="200" fill="var(--placeholder)" />
      <g {...S}>
        <rect x="30" y="56" width="90" height="58" rx="8" transform="rotate(-8 75 85)" />
        <path d="M40 74l70-10M44 98l24-3" />
        <rect x="40" y="126" width="70" height="44" rx="6" />
        <path d="M52 146h46M52 156h30" />
        <circle cx="96" cy="44" r="10" />
        <path d="M96 34v-8M96 62v-8" />
      </g>
    </svg>
  );
}

export function IllPool() {
  return (
    <svg viewBox="0 0 150 200" width="100%" height="100%">
      <rect width="150" height="200" fill="var(--placeholder)" />
      <g {...S}>
        <circle cx="112" cy="40" r="12" />
        <path d="M14 96h122" />
        <path d="M14 112c10-5 20-5 30 0s20 5 30 0 20-5 30 0 20 5 30 0M14 132c10-5 20-5 30 0s20 5 30 0 20-5 30 0 20 5 30 0M14 152c10-5 20-5 30 0s20 5 30 0 20-5 30 0 20 5 30 0" />
        <path d="M34 96V60M30 60h8M34 72h-8" />
        <path d="M118 96V74l-14 22" />
        <path d="M60 96V70a8 8 0 0 1 16 0" />
      </g>
    </svg>
  );
}

const ALL = [IllRoom, IllWindow, IllSuitcase, IllKey, IllPool];

/** 几张微微倾斜叠放的照片 */
export function TiltedStack({ items = [0, 1, 2], height = 240 }: { items?: number[]; height?: number }) {
  const poses = [
    { left: 6, top: 30, rot: -8 },
    { left: 104, top: 18, rot: 7 },
    { left: 55, top: 6, rot: -2 },
  ];
  return (
    <div class="empty-stack" style={{ height }}>
      {items.slice(0, 3).map((k, i) => {
        const C = ALL[k % ALL.length];
        const p = poses[i];
        return (
          <div class="ph" style={{ left: p.left, top: p.top, transform: `rotate(${p.rot}deg)`, zIndex: i }}>
            <C />
          </div>
        );
      })}
    </div>
  );
}
